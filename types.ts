
export enum DeviceStatus {
  ONLINE = 'Online',
  OFFLINE = 'Offline',
  MAINTENANCE = 'Manutenção',
}

export interface AISummaryResponse {
  summary: string;
  nextSteps: string;
  healthScore: number;
}

export interface MaintenanceLog {
  id: string;
  deviceId: string;
  date: string;
  technician: string;
  type: 'Preventiva' | 'Corretiva' | 'Configuração';
  problem?: string;    // Novo: Detalhamento do problema
  solution?: string;   // Novo: Detalhamento da solução
  description: string; // Mantido para compatibilidade/resumo
}

export interface Device {
  id: string;
  hostname: string;
  ip: string;
  mac: string;
  os: string;
  type: string; 
  status: string;
  location: string;
  entity?: string;
  manufacturer?: string;
  model?: string;
  serialNumber?: string;
  processor?: string;
  lastUpdate?: string;
  logs: MaintenanceLog[];
}

export interface AppSettings {
  appTitle: string;
  inventoryTitle: string;
  bgColor: string;
  accentColor: string;
  readOnlyMode: boolean;
  version: string;
}
