import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsSelect } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';

// Postgres hibakód egyedi kulcs (unique constraint) megsértésére - az email oszlopon már
// DB-szinten is van UNIQUE constraint, ez a race condition elleni végső védelmi vonal.
const UNIQUE_VIOLATION = '23505';

// A jelszóra vonatkozó minimumkövetelmény - a kliens oldali validáció mellett a szerver
// oldalon is kikényszerítjük, hogy egy kliens-oldali ellenőrzés megkerülésével (pl. közvetlen
// API hívással) se lehessen ennél rövidebb jelszót beállítani.
const MIN_PASSWORD_LENGTH = 8;

// A passwordHash sosem mehet ki a válaszban, ezért ezt a listát adjuk vissza kliensnek szánt lekérdezéseknél.
// Más modulok (pl. appointments) is ezt használják, amikor a User entitást relációként betöltik.
export const PUBLIC_USER_FIELDS: FindOptionsSelect<User> = {
  id: true,
  username: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  phone: true,
  tajNumber: true,
  isBlocked: true,
  workStartTime: true,
  workEndTime: true,
};

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {}

  // C - CREATE: Új felhasználó mentése az adatbázisba
  async create(createUserDto: CreateUserDto) {
    const { password, role, email, ...rest } = createUserDto;
    // Az emailt mindig kisbetűsre normalizáljuk, hogy a "Teszt@Gmail.com" és a "teszt@gmail.com"
    // ugyanannak a fióknak számítson - így sem bejelentkezéskor, sem regisztrációkor nem lehet
    // ugyanahhoz az email címhez (kis-nagy betűtől függetlenül) több felhasználót csatolni.
    const normalizedEmail = email?.trim().toLowerCase();

    const existing = await this.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictException('Ez az e-mail cím már regisztrálva van.');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // A DB-ben a role egy csupa nagybetűs enum (PATIENT/DOCTOR/ADMIN/ASSISTANT).
    // Ha nincs megadva szerepkör, alapértelmezetten patient legyen.
    const newUser = this.usersRepository.create({
      ...rest,
      email: normalizedEmail,
      role: (role || 'patient').toUpperCase(),
      passwordHash,
    });

    try {
      const savedUser = await this.usersRepository.save(newUser);
      const { passwordHash: _omit, ...safeUser } = savedUser;
      return safeUser;
    } catch (err: any) {
      // Végső védelmi vonal versenyhelyzet (race condition) ellen: ha két regisztráció
      // szinte egyszerre fut le, a fenti findByEmail ellenőrzés mindkettőnél "szabadnak"
      // látszódhat, de a DB unique constraint-je ilyenkor is elutasítja a másodikat.
      if (err.code === UNIQUE_VIOLATION) {
        throw new ConflictException('Ez az e-mail cím már regisztrálva van.');
      }
      throw err;
    }
  }

  // R - READ (All): Összes felhasználó lekérdezése, opcionális role szűréssel
  findAll(role?: string) {
    if (role) {
      // A DB enum csupa nagybetűs, ezért normalizálunk szűrés előtt
      return this.usersRepository.find({ where: { role: role.toUpperCase() }, select: PUBLIC_USER_FIELDS });
    }
    return this.usersRepository.find({ select: PUBLIC_USER_FIELDS });
  }

  // R - READ (One): Egyetlen felhasználó lekérése ID alapján
  findOne(id: number) {
    return this.usersRepository.findOne({ where: { id }, select: PUBLIC_USER_FIELDS });
  }

  // U - UPDATE: Felhasználó adatainak frissítése
  async update(id: number, updateUserDto: UpdateUserDto) {
    if (updateUserDto.email !== undefined) {
      const normalizedEmail = updateUserDto.email?.trim().toLowerCase();
      const existing = await this.findByEmail(normalizedEmail);
      if (existing && existing.id !== id) {
        throw new ConflictException('Ez az e-mail cím már regisztrálva van.');
      }
      updateUserDto = { ...updateUserDto, email: normalizedEmail };
    }

    try {
      await this.usersRepository.update(id, updateUserDto);
    } catch (err: any) {
      if (err.code === UNIQUE_VIOLATION) {
        throw new ConflictException('Ez az e-mail cím már regisztrálva van.');
      }
      throw err;
    }
    return this.findOne(id);
  }

  // Saját jelszó módosítása: a jelenlegi jelszó ellenőrzése után állítja be az újat.
  async changeOwnPassword(id: number, currentPassword: string, newPassword: string) {
    if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestException(`Az új jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie.`);
    }

    // A passwordHash nincs benne a PUBLIC_USER_FIELDS-ben, ezért itt közvetlenül a repository-t
    // használjuk, hogy hozzáférjünk a tárolt hash-hez az összehasonlításhoz.
    const user = await this.usersRepository.findOneBy({ id });
    if (!user) {
      throw new BadRequestException('A felhasználó nem található.');
    }

    const isMatch = await bcrypt.compare(currentPassword || '', user.passwordHash);
    if (!isMatch) {
      // FONTOS: szándékosan BadRequestException (400), NEM UnauthorizedException (401) - a kliens
      // oldali authInterceptor minden 401-es választ lejárt/érvénytelen munkamenetként kezel, és
      // azonnal kijelentkeztetne, holott ez itt csak egy hibásan beírt jelszó, nem munkamenet-hiba.
      throw new BadRequestException('A jelenlegi jelszó helytelen.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.usersRepository.update(id, { passwordHash });
    return { message: 'A jelszó sikeresen módosult.' };
  }

  // Admin által kezdeményezett jelszó-visszaállítás: a jelenlegi jelszó ismerete nélkül,
  // csak a vezérlőpultról, a hívó jogosultságát a kontroller ellenőrzi.
  async resetPassword(id: number, newPassword: string) {
    if (!newPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestException(`Az új jelszónak legalább ${MIN_PASSWORD_LENGTH} karakter hosszúnak kell lennie.`);
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.usersRepository.update(id, { passwordHash });
    return { message: 'A jelszó sikeresen módosult.' };
  }

  // D - DELETE: Felhasználó törlése ID alapján
  async remove(id: number) {
    await this.usersRepository.delete(id);
    return { message: `A(z) ${id}. azonosítójú felhasználó sikeresen törölve lett.` };
  }

  // Kis-nagy betűtől függetlenül keres (LOWER-es összehasonlítás), mert az emailt mindig
  // normalizáljuk mentéskor, de a bejelentkezésnél a felhasználó bármilyen írásmóddal beírhatja.
  async findByEmail(email: string) {
    if (!email) return null;
    return this.usersRepository
      .createQueryBuilder('user')
      .where('LOWER(user.email) = LOWER(:email)', { email: email.trim() })
      .getOne();
  }
}