export class CreateAppointmentDto {
  patientId?: number;
  doctorId: number;
  serviceId: number;
  startTime: string;
  endTime: string;
}
