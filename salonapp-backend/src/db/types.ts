export interface ClientTable {
  id: string;
  first_name: string;
  last_name: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppointmentTable {
  id: string;
  client_id: string | null;
  appointment_date: string | null;
  appointment_time: string | null;
  service: string | null;
  price: number | null;
  status: string;
  notes: string | null;
  raw_text: string | null;
  ai_confidence: number | null;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface OcrJobTable {
  id: string;
  status: string;
  image_path: string;
  raw_ai_response: string | null;
  parsed_count: number;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface Database {
  clients: ClientTable;
  appointments: AppointmentTable;
  ocr_jobs: OcrJobTable;
}
