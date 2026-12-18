export class CreateUserDto {
  username: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role?: string;
  phone?: string;
  tajNumber?: string;
  // Csak DOCTOR szerepkörnél értelmezett: saját rendelési idő ("HH:mm"), ha üres, 08:00-18:00 az alapértelmezett
  workStartTime?: string | null;
  workEndTime?: string | null;
}
