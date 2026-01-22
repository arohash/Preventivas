
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  LayoutDashboard, Monitor, Settings, Search, Laptop, 
  ArrowLeft, List, X, Shield, FileSpreadsheet, Activity, 
  AlertTriangle, Upload, ChevronRight, Camera, Server, 
  Printer, Network, HardDrive, Smartphone, Clock, Cpu, Database,
  ExternalLink, Box, Tag, Building2, Calendar, 
  RefreshCw, Globe, UserCheck, Lock, Palette, Info, CheckCircle2,
  BarChart3, Wifi, Zap, Plus, MapPin, Download
} from 'lucide-react';
import { Device, MaintenanceLog, AppSettings, AISummaryResponse } from './types';
import { getDevices, saveDevice, addLog, exportData, importData, resetAllData, getSettings, saveSettings } from './services/storageService';
import { analyzeDeviceHistory } from './services/geminiService';
import { StatCard } from './components/StatCard';
import { RemoteAccessModal } from './components/RemoteAccessModal';

const AUTHOR = 'Alexandre R Oliveira';

type FilterType = 'all' | 'Computadores' | 'Cameras' | 'Servidores' | 'Impressoras' | 'Ponto' | 'Rede' | 'Mobile' | 'Outros';

const getContrastColor = (hexColor: string): string => {
  const hex = hexColor.replace('#', '');
  const r = parseInt(hex.substr(0, 2), 16);
  const g = parseInt(hex.substr(2, 2), 16);
  const b = parseInt(hex.substr(4, 2), 16);
  const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
  return (yiq >= 128) ? '#000000' : '#ffffff';
};

const App: React.FC = () => {
  const [view, setView] = useState<'dashboard' | 'devices' | 'detail' | 'settings'>('dashboard');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [devices, setDevices] = useState<Device[]>([]);
  const [settings, setSettings] = useState<AppSettings>(getSettings());
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [modals, setModals] = useState({ device: false, log: false, remote: false });
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  useEffect(() => {
    setDevices(getDevices());
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--bg-page', settings.bgColor);
    root.style.setProperty('--accent-color', settings.accentColor);
    const bgContrast = getContrastColor(settings.bgColor);
    const accentContrast = getContrastColor(settings.accentColor);
    root.style.setProperty('--bg-contrast', bgContrast);
    root.style.setProperty('--accent-contrast', accentContrast);
    const secondaryColor = bgContrast === '#000000' ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)';
    root.style.setProperty('--text-body', secondaryColor);
  }, [settings]);

  const handleUpdateSettings = (newSettings: AppSettings) => {
    saveSettings(newSettings);
    setSettings(newSettings);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await importData(file);
      const updatedList = getDevices();
      setDevices(updatedList); // Atualiza o estado para refletir na UI
      alert(`Sincronização concluída!\n\n${result.added} novos ativos adicionados.\n${result.updated} ativos existentes atualizados.`);
    } catch (err: any) {
      alert(`Erro na importação: ${err.message || "Arquivo inválido"}`);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const filteredDevices = useMemo(() => {
    let filtered = devices;
    if (activeFilter !== 'all') {
      filtered = filtered.filter(d => {
        const type = (d.type || '').toLowerCase();
        switch(activeFilter) {
          case 'Computadores': return type.includes('computador') || type.includes('notebook') || type.includes('desktop');
          case 'Cameras': return type.includes('câmera') || type.includes('cftv') || type.includes('camera') || type.includes('dvr') || type.includes('nvr');
          case 'Servidores': return type.includes('servidor') || type.includes('server');
          case 'Impressoras': return type.includes('impressora') || type.includes('printer');
          case 'Ponto': return type.includes('ponto') || type.includes('relógio');
          case 'Rede': return type.includes('rede') || type.includes('switch') || type.includes('wifi');
          case 'Mobile': return type.includes('mobile') || type.includes('tablet') || type.includes('coletor');
          default: return true;
        }
      });
    }
    const s = searchTerm.toLowerCase();
    if (s) {
      filtered = filtered.filter(d => 
        (d.hostname || '').toLowerCase().includes(s) || 
        (d.ip || '').includes(s) || 
        (d.location || '').toLowerCase().includes(s) ||
        (d.manufacturer || '').toLowerCase().includes(s)
      );
    }
    return filtered;
  }, [devices, activeFilter, searchTerm]);

  const globalLatestHistory = useMemo(() => {
    const allLogs: (MaintenanceLog & { deviceName: string })[] = [];
    devices.forEach(d => {
      const logs = Array.isArray(d.logs) ? d.logs : [];
      logs.forEach(log => {
        allLogs.push({ ...log, deviceName: d.hostname });
      });
    });
    
    return allLogs.sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : 0;
      const dateB = b.date ? new Date(b.date).getTime() : 0;
      return dateB - dateA;
    }).slice(0, 15);
  }, [devices]);

  const stats = useMemo(() => {
    const allLogs = devices.flatMap(d => Array.isArray(d.logs) ? d.logs : []);
    const totalLogs = allLogs.length || 1;
    const correctiveCount = allLogs.filter(l => l.type === 'Corretiva').length;
    const repairRate = ((correctiveCount / totalLogs) * 100).toFixed(1);

    return {
      total: devices.length,
      computers: devices.filter(d => {
         const type = (d.type || '').toLowerCase();
         return type.includes('computador') || type.includes('notebook') || type.includes('desktop');
      }).length,
      repairRate: `${repairRate}%`,
      offline: devices.filter(d => {
         const st = (d.status || '').toLowerCase();
         return st === 'inativo' || st === 'dead' || st === 'offline';
      }).length
    };
  }, [devices]);

  const handleSave = (data: Device) => {
    if (settings.readOnlyMode) return alert("O sistema está em Modo Leitura.");
    try {
      const updated = saveDevice(data);
      setDevices(updated);
      setModals({...modals, device: false});
    } catch (error: any) {
      alert(error.message);
    }
  };

  return (
    <div className="flex h-screen font-sans overflow-hidden" style={{ backgroundColor: 'var(--bg-page)', color: 'var(--bg-contrast)' }}>
      {/* SIDEBAR */}
      <aside className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 text-slate-300">
        <div className="p-6 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-1">
            <Shield className="text-accent" size={20} />
            <h1 className="font-bold text-white text-sm uppercase tracking-tighter">{settings.appTitle}</h1>
          </div>
          <p className="text-[9px] text-slate-500 font-black uppercase tracking-widest">NOC CORPORATIVO</p>
        </div>
        
        <div className="flex-1 p-4 space-y-1 overflow-y-auto custom-scrollbar">
          <button onClick={() => setView('dashboard')} className={`w-full flex items-center px-4 py-3 rounded-xl transition-all ${view === 'dashboard' ? 'bg-accent text-accent-contrast font-bold shadow-lg shadow-accent/20' : 'hover:bg-slate-800'}`}>
            <LayoutDashboard size={18} className="mr-3" /> Dashboard
          </button>
          <button onClick={() => { setView('devices'); setActiveFilter('all'); }} className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all ${view === 'devices' && activeFilter === 'all' ? 'bg-accent text-accent-contrast font-bold shadow-lg shadow-accent/20' : 'hover:bg-slate-800'}`}>
            <div className="flex items-center"><List size={18} className="mr-3" /> Todos os Ativos</div>
            <span className="text-[10px] bg-black/20 px-2 py-0.5 rounded-full">{devices.length}</span>
          </button>
          
          <div className="pt-4 mt-4 border-t border-slate-800">
            <p className="text-[10px] font-black text-slate-600 uppercase px-4 mb-2 tracking-widest">Filtros de Rede</p>
            <CatNav icon={<Server size={16}/>} label="Servidores" id="Servidores" activeFilter={activeFilter} view={view} onClick={() => {setView('devices'); setActiveFilter('Servidores');}} />
            <CatNav icon={<Monitor size={16}/>} label="Estações" id="Computadores" activeFilter={activeFilter} view={view} onClick={() => {setView('devices'); setActiveFilter('Computadores');}} />
            <CatNav icon={<Printer size={16}/>} label="Impressoras" id="Impressoras" activeFilter={activeFilter} view={view} onClick={() => {setView('devices'); setActiveFilter('Impressoras');}} />
            <CatNav icon={<Camera size={16}/>} label="Monitoramento" id="Cameras" activeFilter={activeFilter} view={view} onClick={() => {setView('devices'); setActiveFilter('Cameras');}} />
            <CatNav icon={<Smartphone size={16}/>} label="Mobile/Coletores" id="Mobile" activeFilter={activeFilter} view={view} onClick={() => {setView('devices'); setActiveFilter('Mobile');}} />
            <CatNav icon={<Clock size={16}/>} label="Relógio Ponto" id="Ponto" activeFilter={activeFilter} view={view} onClick={() => {setView('devices'); setActiveFilter('Ponto');}} />
          </div>

          <button onClick={() => setView('settings')} className={`w-full mt-auto flex items-center px-4 py-3 rounded-xl transition-all ${view === 'settings' ? 'bg-accent text-accent-contrast font-bold' : 'hover:bg-slate-800'}`}>
            <Settings size={18} className="mr-3" /> Configurações
          </button>
        </div>

        <div className="p-4 bg-slate-900/80 border-t border-slate-800">
          <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700/50">
            <p className="text-[8px] text-slate-500 uppercase font-black tracking-widest mb-1">Gestor TI:</p>
            <p className="text-[10px] text-white font-bold">{AUTHOR}</p>
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 border-b border-slate-800 flex items-center justify-between px-8 bg-slate-900/50 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-6">
            <div className="relative w-96 text-slate-300">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
              <input type="text" placeholder="Procurar computador..." className="w-full bg-slate-800 border-none rounded-2xl py-2 pl-12 pr-4 text-sm focus:ring-2 focus:ring-accent outline-none" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
            </div>
            <div className="flex items-center gap-2 bg-slate-800/50 px-3 py-1.5 rounded-full border border-slate-700">
              <div className={`w-2 h-2 rounded-full ${process.env.API_KEY ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-red-500'}`}></div>
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">AI Status</span>
            </div>
          </div>
          {!settings.readOnlyMode && (
            <button onClick={() => { setEditingDevice(null); setModals({...modals, device: true}); }} className="bg-accent text-accent-contrast px-6 py-2.5 rounded-2xl text-xs font-black uppercase tracking-widest hover:brightness-110 shadow-lg transition-all active:scale-95">
              Novo Ativo
            </button>
          )}
        </header>

        <div className="flex-1 overflow-y-auto p-8 animate-fade-in">
          {view === 'dashboard' && (
            <div className="space-y-8 max-w-7xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <StatCard title="Total Ativos" value={stats.total} icon={<Database/>} colorClass="bg-blue-500" />
                <StatCard title="Taxa de Conserto" value={stats.repairRate} icon={<AlertTriangle/>} colorClass="bg-red-500" />
                <StatCard title="Estações" value={stats.computers} icon={<Monitor/>} colorClass="bg-purple-500" />
                <StatCard title="Offline" value={stats.offline} icon={<Activity/>} colorClass="bg-gray-500" />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 space-y-8">
                  <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-10 relative overflow-hidden shadow-2xl text-white group">
                    <div className="absolute top-0 right-0 p-10 opacity-10 group-hover:opacity-20 transition-opacity">
                      <Zap size={120} className="text-accent" />
                    </div>
                    <h3 className="font-black text-3xl mb-4 uppercase tracking-tighter">Sincronização do Scanner</h3>
                    <p className="text-slate-400 text-lg leading-relaxed max-w-2xl">
                      Utilize o Advanced IP Scanner para mapear sua rede e importe o arquivo XML aqui. O sistema identificará automaticamente novos computadores e manterá o histórico dos antigos.
                    </p>
                    <div className="mt-8 flex gap-4">
                       <button onClick={() => fileInputRef.current?.click()} className="bg-accent text-accent-contrast px-8 py-3 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all shadow-xl">
                          <Upload size={16}/> Importar Scanner / Backup
                       </button>
                       <MaintenanceDistribution devices={devices} />
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 shadow-2xl flex flex-col h-[600px] text-white">
                  <div className="flex items-center justify-between mb-6 border-b border-slate-800 pb-4">
                    <h3 className="text-white font-black text-sm uppercase tracking-widest flex items-center gap-2">
                      <Clock size={18} className="text-accent" /> Linha do Tempo
                    </h3>
                  </div>
                  <div className="space-y-4 overflow-y-auto flex-1 pr-2 custom-scrollbar">
                    {globalLatestHistory.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-slate-600 opacity-20">
                        <Activity size={40} className="mb-4" />
                        <p className="text-sm">Sem atividades recentes.</p>
                      </div>
                    ) : (
                      globalLatestHistory.map((log) => (
                        <div key={log.id} className="bg-slate-800/40 p-5 rounded-3xl border border-slate-800/50 hover:border-accent/30 transition-all">
                          <div className="flex justify-between items-start mb-2">
                            <span className="text-[10px] font-black text-accent uppercase truncate w-24">{log.deviceName}</span>
                            <span className={`text-[7px] px-1.5 py-0.5 rounded font-black uppercase ${
                              log.type === 'Corretiva' ? 'bg-red-500/20 text-red-400' : 
                              log.type === 'Configuração' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'
                            }`}>
                              {log.type}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-200 font-bold mb-1">
                            {log.problem || log.description}
                          </p>
                          {log.solution && <p className="text-[10px] text-slate-400 italic">S: {log.solution}</p>}
                          <div className="flex justify-between items-center mt-3 text-[8px] text-slate-500 font-bold border-t border-slate-700/30 pt-2">
                            <span>{new Date(log.date).toLocaleDateString()}</span>
                            <span>{log.technician}</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {view === 'devices' && (
            <div className="space-y-6">
              <h2 className="text-3xl font-black uppercase tracking-tighter" style={{ color: 'var(--bg-contrast)' }}>{activeFilter === 'all' ? settings.inventoryTitle : activeFilter}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredDevices.map(d => (
                  <DeviceCard key={d.id} device={d} onClick={() => { setSelectedDeviceId(d.id); setView('detail'); }} />
                ))}
              </div>
            </div>
          )}

          {view === 'detail' && selectedDeviceId && (
             <DetailView 
                id={selectedDeviceId} 
                devices={devices} 
                setDevices={setDevices} 
                setView={setView} 
                setModals={setModals} 
                modals={modals} 
                setEditingDevice={setEditingDevice}
                settings={settings}
             />
          )}

          {view === 'settings' && (
            <div className="max-w-4xl mx-auto">
               <SettingsView settings={settings} handleUpdateSettings={handleUpdateSettings} fileInputRef={fileInputRef} handleImportFile={handleImportFile} exportData={exportData} resetAllData={resetAllData} />
            </div>
          )}
        </div>
      </main>

      <input type="file" ref={fileInputRef} className="hidden" accept=".json,.xml" onChange={handleImportFile} />

      {modals.device && (
        <DeviceFormModal 
          device={editingDevice} 
          onClose={() => setModals({...modals, device: false})} 
          onSave={handleSave} 
        />
      )}

      {modals.log && selectedDeviceId && (
        <LogFormModal 
          onClose={() => setModals({...modals, log: false})} 
          onSave={(data: any) => { 
            const updated = addLog(selectedDeviceId, data);
            setDevices(updated);
            setModals({...modals, log: false}); 
          }} 
        />
      )}

      {modals.remote && selectedDeviceId && (
        <RemoteAccessModal 
          hostname={devices.find(d => d.id === selectedDeviceId)?.hostname || ''} 
          ip={devices.find(d => d.id === selectedDeviceId)?.ip || ''} 
          onClose={() => setModals({...modals, remote: false})} 
        />
      )}
    </div>
  );
};

// DetailView component implementation to fix "Cannot find name 'DetailView'" error
const DetailView: React.FC<{
  id: string;
  devices: Device[];
  setDevices: React.Dispatch<React.SetStateAction<Device[]>>;
  setView: React.Dispatch<React.SetStateAction<'dashboard' | 'devices' | 'detail' | 'settings'>>;
  setModals: React.Dispatch<React.SetStateAction<any>>;
  modals: any;
  setEditingDevice: React.Dispatch<React.SetStateAction<Device | null>>;
  settings: AppSettings;
}> = ({ id, devices, setDevices, setView, setModals, modals, setEditingDevice, settings }) => {
  const device = devices.find(d => d.id === id);
  const [aiResult, setAiResult] = useState<AISummaryResponse | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);

  if (!device) return <div className="text-white">Ativo não encontrado.</div>;

  const handleAnalyze = async () => {
    setLoadingAi(true);
    try {
      const result = await analyzeDeviceHistory(device.hostname, device.logs);
      setAiResult(result);
    } catch (err: any) {
      alert(err.message === 'LIMITE_EXCEDIDO' ? "Limite da IA excedido." : "Erro ao analisar histórico.");
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-20">
      <div className="flex items-center justify-between">
        <button onClick={() => setView('devices')} className="flex items-center text-slate-400 hover:text-white transition gap-2 group">
          <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" /> 
          <span className="text-xs font-black uppercase tracking-widest">Voltar para Inventário</span>
        </button>
        <div className="flex gap-4">
          <button onClick={() => setModals({...modals, remote: true})} className="bg-slate-800 text-white px-6 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-slate-700 hover:bg-slate-700 transition flex items-center gap-2">
            <ExternalLink size={14} /> Acesso Remoto
          </button>
          {!settings.readOnlyMode && (
            <>
              <button onClick={() => { setEditingDevice(device); setModals({...modals, device: true}); }} className="bg-slate-800 text-white px-6 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-slate-700 hover:bg-slate-700 transition flex items-center gap-2">
                Editar
              </button>
              <button onClick={() => setModals({...modals, log: true})} className="bg-accent text-accent-contrast px-6 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:brightness-110 shadow-lg flex items-center gap-2">
                <Plus size={14} /> Novo Log
              </button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 shadow-2xl relative overflow-hidden">
             <div className="relative z-10">
               <div className="flex items-center gap-4 mb-6">
                  <div className="p-4 bg-accent/20 rounded-2xl text-accent">
                    <Monitor size={32} />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black text-white uppercase tracking-tighter">{device.hostname}</h2>
                    <p className="text-slate-500 font-mono text-sm">{device.ip}</p>
                  </div>
               </div>
               
               <div className="grid grid-cols-2 gap-y-6">
                 <InfoItem label="Status" value={device.status} />
                 <InfoItem label="Tipo" value={device.type} />
                 <InfoItem label="Local" value={device.location} />
                 <InfoItem label="MAC" value={device.mac || 'N/A'} />
                 <InfoItem label="Fabricante" value={device.manufacturer || 'Desconhecido'} />
                 <InfoItem label="OS" value={device.os || 'Windows'} />
               </div>
             </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 shadow-2xl overflow-hidden group">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-white font-black text-sm uppercase tracking-widest flex items-center gap-2">
                <Activity size={18} className="text-emerald-500" /> Saúde do Ativo
              </h3>
              <button 
                onClick={handleAnalyze} 
                disabled={loadingAi}
                className="bg-emerald-500 text-white p-2 rounded-xl hover:scale-110 transition disabled:opacity-50"
              >
                <RefreshCw size={16} className={loadingAi ? 'animate-spin' : ''} />
              </button>
            </div>
            
            {aiResult ? (
              <div className="space-y-4 animate-fade-in">
                <div className="flex items-center justify-between">
                   <span className="text-[10px] text-slate-500 font-black uppercase">Score:</span>
                   <span className={`text-2xl font-black ${aiResult.healthScore > 80 ? 'text-emerald-400' : aiResult.healthScore > 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                      {aiResult.healthScore}%
                   </span>
                </div>
                <div className="bg-slate-800/50 p-4 rounded-2xl border border-slate-700/50">
                  <p className="text-[10px] font-black text-emerald-400 uppercase mb-2">Resumo IA</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{aiResult.summary}</p>
                </div>
                <div className="bg-slate-800/50 p-4 rounded-2xl border border-slate-700/50">
                  <p className="text-[10px] font-black text-blue-400 uppercase mb-2">Próximos Passos</p>
                  <p className="text-xs text-slate-300 leading-relaxed">{aiResult.nextSteps}</p>
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-xs text-slate-500 mb-4">A análise preditiva processa o histórico de logs para identificar riscos.</p>
                <button onClick={handleAnalyze} disabled={loadingAi} className="text-[10px] font-black text-accent uppercase tracking-widest border border-accent/30 px-4 py-2 rounded-full hover:bg-accent hover:text-white transition">
                  {loadingAi ? 'Analisando...' : 'Iniciar Análise'}
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-[2.5rem] p-8 shadow-2xl flex flex-col max-h-[800px]">
           <div className="flex items-center justify-between mb-8">
              <h3 className="text-white font-black text-sm uppercase tracking-widest flex items-center gap-2">
                <List size={18} className="text-accent" /> Histórico de Manutenção
              </h3>
              <span className="text-[10px] bg-slate-800 px-3 py-1 rounded-full font-black text-slate-400 uppercase">{device.logs?.length || 0} Registros</span>
           </div>

           <div className="space-y-4 overflow-y-auto flex-1 pr-2 custom-scrollbar text-white">
             {(!device.logs || device.logs.length === 0) ? (
                <div className="flex flex-col items-center justify-center py-20 text-slate-700">
                   <Clock size={48} className="mb-4 opacity-20" />
                   <p className="text-sm">Nenhum registro encontrado para este ativo.</p>
                </div>
             ) : (
               device.logs.map((log) => (
                 <div key={log.id} className="bg-slate-800/30 border border-slate-800 p-6 rounded-3xl hover:border-slate-700 transition-all">
                   <div className="flex justify-between items-start mb-4">
                     <div className="flex items-center gap-3">
                       <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase ${
                         log.type === 'Corretiva' ? 'bg-red-500/20 text-red-400' : 
                         log.type === 'Configuração' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'
                       }`}>
                         {log.type}
                       </span>
                       <span className="text-[10px] text-slate-500 font-bold uppercase">{new Date(log.date).toLocaleDateString()}</span>
                     </div>
                     <span className="text-[9px] font-black text-slate-600 uppercase tracking-widest">Téc: {log.technician}</span>
                   </div>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                         <p className="text-[9px] font-black text-slate-600 uppercase tracking-widest mb-1">Problema</p>
                         <p className="text-xs text-white leading-relaxed">{log.problem || log.description}</p>
                      </div>
                      {log.solution && (
                        <div>
                           <p className="text-[9px] font-black text-slate-600 uppercase tracking-widest mb-1">Solução</p>
                           <p className="text-xs text-slate-300 leading-relaxed italic">{log.solution}</p>
                        </div>
                      )}
                   </div>
                 </div>
               ))
             )}
           </div>
        </div>
      </div>
    </div>
  );
};

// SettingsView component implementation to fix "Cannot find name 'SettingsView'" error
const SettingsView: React.FC<{
  settings: AppSettings;
  handleUpdateSettings: (newSettings: AppSettings) => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  handleImportFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  exportData: () => void;
  resetAllData: () => void;
}> = ({ settings, handleUpdateSettings, fileInputRef, handleImportFile, exportData, resetAllData }) => {
  return (
    <div className="space-y-12 animate-fade-in pb-20">
      <div className="flex items-center gap-4">
         <div className="p-4 bg-slate-800 rounded-3xl text-accent">
            <Settings size={32} />
         </div>
         <div>
            <h2 className="text-4xl font-black text-white uppercase tracking-tighter">Configurações</h2>
            <p className="text-slate-500 text-xs font-black uppercase tracking-widest">Personalização e Dados</p>
         </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* App Settings */}
        <div className="bg-slate-900 border border-slate-800 rounded-[3rem] p-10 shadow-2xl">
           <h3 className="text-lg font-black text-white uppercase tracking-widest mb-8 flex items-center gap-2">
             <Palette size={20} className="text-accent" /> Aparência
           </h3>
           <div className="space-y-6">
              <div>
                 <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Título do Sistema</label>
                 <input className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-bold" value={settings.appTitle} onChange={e => handleUpdateSettings({...settings, appTitle: e.target.value})} />
              </div>
              <div>
                 <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Título do Inventário</label>
                 <input className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-bold" value={settings.inventoryTitle} onChange={e => handleUpdateSettings({...settings, inventoryTitle: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                 <div>
                    <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Cor de Fundo</label>
                    <div className="flex gap-2 items-center">
                       <input type="color" className="w-10 h-10 rounded-lg bg-transparent border-none cursor-pointer" value={settings.bgColor} onChange={e => handleUpdateSettings({...settings, bgColor: e.target.value})} />
                       <span className="text-[10px] font-mono text-slate-400 uppercase">{settings.bgColor}</span>
                    </div>
                 </div>
                 <div>
                    <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Cor de Destaque</label>
                    <div className="flex gap-2 items-center">
                       <input type="color" className="w-10 h-10 rounded-lg bg-transparent border-none cursor-pointer" value={settings.accentColor} onChange={e => handleUpdateSettings({...settings, accentColor: e.target.value})} />
                       <span className="text-[10px] font-mono text-slate-400 uppercase">{settings.accentColor}</span>
                    </div>
                 </div>
              </div>
           </div>
        </div>

        {/* System Info */}
        <div className="bg-slate-900 border border-slate-800 rounded-[3rem] p-10 shadow-2xl flex flex-col">
           <h3 className="text-lg font-black text-white uppercase tracking-widest mb-8 flex items-center gap-2">
             <Info size={20} className="text-accent" /> Sistema
           </h3>
           <div className="space-y-8 flex-1">
              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-2xl border border-slate-700/50">
                 <div className="flex items-center gap-3">
                    <Lock size={18} className={settings.readOnlyMode ? 'text-red-400' : 'text-emerald-400'} />
                    <div>
                       <p className="text-xs font-black text-white uppercase">Modo de Leitura</p>
                       <p className="text-[9px] text-slate-500 uppercase font-bold">Bloqueia edições e exclusões</p>
                    </div>
                 </div>
                 <button 
                  onClick={() => handleUpdateSettings({...settings, readOnlyMode: !settings.readOnlyMode})}
                  className={`w-12 h-6 rounded-full transition-all relative ${settings.readOnlyMode ? 'bg-red-500' : 'bg-slate-700'}`}
                 >
                   <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${settings.readOnlyMode ? 'left-7' : 'left-1'}`}></div>
                 </button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                 <div className="p-4 bg-slate-800/50 rounded-2xl border border-slate-700/50">
                    <p className="text-[8px] text-slate-500 uppercase font-black tracking-widest mb-1">Versão do App</p>
                    <p className="text-xl font-black text-white">v{settings.version}</p>
                 </div>
                 <div className="p-4 bg-slate-800/50 rounded-2xl border border-slate-700/50">
                    <p className="text-[8px] text-slate-500 uppercase font-black tracking-widest mb-1">Developer</p>
                    <p className="text-[10px] font-black text-accent uppercase">{AUTHOR}</p>
                 </div>
              </div>
           </div>

           <div className="mt-8 grid grid-cols-2 gap-4">
              <button onClick={exportData} className="bg-slate-800 text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 hover:bg-slate-700 transition">
                 <Download size={14} /> Exportar Backup
              </button>
              <button onClick={() => fileInputRef.current?.click()} className="bg-slate-800 text-white py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 hover:bg-slate-700 transition">
                 <Upload size={14} /> Importar Dados
              </button>
           </div>
           
           <button onClick={resetAllData} className="mt-4 w-full border border-red-500/30 text-red-400 py-4 rounded-2xl font-black uppercase text-[10px] tracking-widest hover:bg-red-500 hover:text-white transition-all">
              Resetar Banco de Dados
           </button>
        </div>
      </div>
    </div>
  );
};

const CatNav: React.FC<{ icon: React.ReactNode; label: string; id: FilterType; activeFilter: FilterType; view: string; onClick: () => void }> = ({ icon, label, id, activeFilter, view, onClick }) => (
  <button 
    onClick={onClick} 
    className={`w-full flex items-center px-4 py-2 rounded-xl transition-all text-xs font-medium mb-1 ${view === 'devices' && activeFilter === id ? 'bg-accent/10 text-accent font-bold' : 'hover:bg-slate-800 text-slate-400'}`}
  >
    <span className="mr-3">{icon}</span> {label}
  </button>
);

const MaintenanceDistribution: React.FC<{ devices: Device[] }> = ({ devices }) => {
  const allLogs = devices.flatMap(d => d.logs || []);
  const total = allLogs.length;
  if (total === 0) return null;
  
  const types = [
    { label: 'Prev.', type: 'Preventiva', color: 'bg-emerald-500' },
    { label: 'Corr.', type: 'Corretiva', color: 'bg-red-500' },
    { label: 'Cfg.', type: 'Configuração', color: 'bg-blue-500' }
  ];

  return (
    <div className="flex items-center gap-4 bg-slate-800/50 px-4 py-2 rounded-2xl border border-slate-700">
      {types.map(t => {
        const count = allLogs.filter(l => l.type === t.type).length;
        const pct = ((count / total) * 100).toFixed(0);
        return (
          <div key={t.type} className="flex items-center gap-2">
            <div className={`w-1.5 h-1.5 rounded-full ${t.color}`}></div>
            <span className="text-[10px] font-black text-slate-400 uppercase">{t.label}: {pct}%</span>
          </div>
        );
      })}
    </div>
  );
};

const DeviceCard: React.FC<{ device: Device; onClick: () => void }> = ({ device, onClick }) => {
  const isOffline = ['inativo', 'dead', 'offline'].includes(device.status?.toLowerCase());
  
  const getIcon = () => {
    const t = device.type?.toLowerCase() || '';
    if (t.includes('servidor')) return <Server size={20} />;
    if (t.includes('impressora')) return <Printer size={20} />;
    if (t.includes('câmera') || t.includes('cftv')) return <Camera size={20} />;
    if (t.includes('rede') || t.includes('switch')) return <Network size={20} />;
    if (t.includes('ponto')) return <Clock size={20} />;
    if (t.includes('mobile')) return <Smartphone size={20} />;
    return <Monitor size={20} />;
  };

  return (
    <div 
      onClick={onClick}
      className="bg-slate-900 border border-slate-800 p-6 rounded-[2rem] hover:border-accent/50 transition-all cursor-pointer group shadow-xl relative overflow-hidden"
    >
      <div className="flex justify-between items-start mb-4 relative z-10">
        <div className="p-3 rounded-2xl bg-slate-800 text-slate-400 group-hover:bg-accent group-hover:text-accent-contrast transition-colors shadow-lg">
          {getIcon()}
        </div>
        <div className="flex flex-col items-end">
          <div className="flex items-center gap-1.5 mb-1">
            <div className={`w-2 h-2 rounded-full ${isOffline ? 'bg-red-500 animate-pulse' : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'}`}></div>
            <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">{device.status}</span>
          </div>
          <span className="text-[8px] font-bold text-slate-600 uppercase">{device.type}</span>
        </div>
      </div>
      
      <div className="relative z-10">
        <h4 className="text-white font-black text-lg truncate group-hover:text-accent transition-colors">{device.hostname}</h4>
        <p className="text-slate-500 text-[11px] font-bold mb-4 font-mono">{device.ip}</p>
      </div>

      <div className="pt-4 border-t border-slate-800/50 flex justify-between items-center relative z-10">
        <div className="flex items-center gap-1.5">
          <Box size={12} className="text-slate-600" />
          <span className="text-[9px] font-black text-slate-600 uppercase tracking-widest truncate max-w-[100px]">{device.location}</span>
        </div>
        <div className="bg-slate-800/50 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
          <ChevronRight size={14} className="text-accent" />
        </div>
      </div>
      
      <div className="absolute -right-4 -bottom-4 opacity-5 group-hover:opacity-10 transition-opacity">
        {getIcon()}
      </div>
    </div>
  );
};

const DeviceFormModal: React.FC<{ device: Device | null, onClose: any, onSave: any }> = ({ device, onClose, onSave }) => {
  const [f, setF] = useState<Device>(device || { id: '', hostname: '', ip: '', mac: '', os: 'Windows', location: 'Geral', type: 'Computador/Desktop', status: 'Ativo', logs: [] });
  return (
    <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-50 p-4 backdrop-blur-md overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-[3rem] p-12 my-8 shadow-2xl border-t-accent border-t-8">
        <div className="flex justify-between mb-8 items-center">
          <h3 className="text-2xl font-black text-white uppercase tracking-tighter">Ficha do Ativo</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition"><X size={32}/></button>
        </div>
        <form onSubmit={e => { e.preventDefault(); onSave(f); }} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Hostname</label>
              <input required className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-black uppercase" value={f.hostname} onChange={e => setF({...f, hostname: e.target.value})} />
            </div>
            <div>
              <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">IP</label>
              <input required className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-mono font-bold" value={f.ip} onChange={e => setF({...f, ip: e.target.value})} />
            </div>
            <div>
              <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">MAC</label>
              <input className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-mono" value={f.mac || ''} onChange={e => setF({...f, mac: e.target.value})} placeholder="00:00:00:00:00:00" />
            </div>
            <div>
              <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Tipo</label>
              <select className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-black" value={f.type} onChange={e => setF({...f, type: e.target.value})}>
                 <option value="Computador/Desktop">Computador/Desktop</option>
                 <option value="Servidor">Servidor</option>
                 <option value="Impressora">Impressora</option>
                 <option value="Câmera/CFTV">Câmera/CFTV</option>
                 <option value="Ponto">Relógio Ponto</option>
                 <option value="Mobile">Mobile/Coletor</option>
                 <option value="Rede">Equip. Rede</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Status</label>
              <select className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-black" value={f.status} onChange={e => setF({...f, status: e.target.value})}>
                 <option value="Ativo">Ativo / Online</option>
                 <option value="Inativo">Inativo / Offline</option>
                 <option value="Manutenção">Em Manutenção</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Localização</label>
              <input className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white" value={f.location || ''} onChange={e => setF({...f, location: e.target.value})} placeholder="Ex: Portaria, TI..." />
            </div>
          </div>
          <button className="w-full bg-accent text-accent-contrast py-5 rounded-2xl font-black uppercase text-xs shadow-2xl hover:brightness-110 active:scale-95 transition-all">Salvar Registro</button>
        </form>
      </div>
    </div>
  );
};

const LogFormModal: React.FC<{ onClose: any, onSave: any }> = ({ onClose, onSave }) => {
  const [f, setF] = useState({ 
    technician: AUTHOR, 
    type: 'Preventiva' as any, 
    problem: '', 
    solution: '', 
    date: new Date().toISOString() 
  });

  return (
    <div className="fixed inset-0 bg-black/95 flex items-center justify-center z-50 p-4 backdrop-blur-md overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-xl rounded-[3rem] p-12 shadow-2xl border-t-accent border-t-8 my-8 animate-premium">
        <div className="flex justify-between items-center mb-8">
          <h3 className="text-2xl font-black text-white uppercase tracking-tighter">Lançar Manutenção</h3>
          <button onClick={onClose} className="text-slate-500 hover:text-white transition"><X size={32}/></button>
        </div>
        
        <form onSubmit={e => { e.preventDefault(); onSave({...f, description: f.problem}); }} className="space-y-6">
          <div className="grid grid-cols-2 gap-4">
             <div>
                <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Tipo de Atividade</label>
                <select className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-black" value={f.type} onChange={e => setF({...f, type: e.target.value as any})}>
                   <option value="Preventiva">Preventiva (Rotina)</option>
                   <option value="Corretiva">Corretiva (Conserto)</option>
                   <option value="Configuração">Configuração</option>
                </select>
             </div>
             <div>
                <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Técnico</label>
                <input className="w-full bg-slate-800 rounded-2xl p-4 text-sm border border-slate-700 text-white font-bold" value={f.technician} onChange={e => setF({...f, technician: e.target.value})} />
             </div>
          </div>
          
          <div>
            <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Descrição do Problema</label>
            <textarea required className="w-full bg-slate-800 rounded-2xl p-6 text-sm border border-slate-700 h-32 resize-none text-white font-medium" placeholder="Qual era a falha reportada?" value={f.problem} onChange={e => setF({...f, problem: e.target.value})} />
          </div>
          
          <div>
            <label className="text-[10px] text-slate-600 uppercase font-black mb-2 block tracking-widest">Solução Efetuada</label>
            <textarea required className="w-full bg-slate-800 rounded-2xl p-6 text-sm border border-slate-700 h-32 resize-none text-white font-medium" placeholder="O que foi feito para sanar o problema?" value={f.solution} onChange={e => setF({...f, solution: e.target.value})} />
          </div>

          <button className="w-full bg-accent text-accent-contrast py-5 rounded-2xl font-black uppercase text-xs shadow-2xl hover:brightness-110 active:scale-95 transition-all">Finalizar Chamado</button>
        </form>
      </div>
    </div>
  );
};

const Badge: React.FC<{ icon: React.ReactNode; text: string }> = ({ icon, text }) => (
  <div className="flex items-center gap-1.5 bg-white/5 border border-white/10 px-3 py-1.5 rounded-xl">
    <span className="text-slate-400">{icon}</span>
    <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest">{text}</span>
  </div>
);

const InfoItem: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{label}</p>
    <p className="text-xs font-bold text-white truncate" title={value}>{value}</p>
  </div>
);

export default App;
