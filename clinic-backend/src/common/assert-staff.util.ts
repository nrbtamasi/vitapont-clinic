import { ForbiddenException } from '@nestjs/common';

// Közös segédfüggvény: a patient szerepkör nem férhet hozzá staff-only (admin/doctor/assistant)
// műveletekhez. Korábban ugyanez a pár soros if/throw kontrollerenként (appointments, services,
// doctor-services, doctor-leave, users) külön-külön volt megírva - ide lett kiemelve, egyedi
// üzenettel hívható a hívó kontextusához illő szöveggel.
export function assertStaff(req: any, message = 'Nincs jogosultságod ehhez a művelethez!') {
  if (req.user.role?.toLowerCase() === 'patient') {
    throw new ForbiddenException(message);
  }
}
