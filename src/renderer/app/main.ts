import {
  Activity,
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronDown,
  ChevronLeft,
  createIcons,
  ExternalLink,
  Eye,
  EyeOff,
  FolderGit2,
  Globe,
  Heart,
  Home,
  Info,
  Lock,
  Minus,
  Pencil,
  Pin,
  Plus,
  PlusCircle,
  Power,
  Radar,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldCheck,
  ShieldOff,
  ShieldPlus,
  Signal,
  Terminal,
  Trash2,
  User,
  X,
  Zap,
} from 'lucide';
import type { ActivityLogEntry } from '../../domain/entities/ActivityLog';
import type {
  ConnectionState,
  NetworkTelemetry,
} from '../../domain/entities/ConnectionStatus';
import type { VpnProfileProps } from '../../domain/entities/VpnProfile';
import type { Ml2tpBridgeApi } from '../../shared/ipcTypes';
import { getRegionFullName, renderFlagSvg } from './flags';
import {
  escapeHtml,
  formatBytes,
  formatBytesPerSec,
  formatDuration,
  formatTimestamp,
} from './formatters';
import { buildDottedWorldMapSvg } from './worldMap';

declare global {
  interface Window {
    ml2tp: Ml2tpBridgeApi;
  }
}

const LUCIDE_ICONS = {
  Activity,
  AlertCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronDown,
  ChevronLeft,
  ExternalLink,
  Eye,
  EyeOff,
  FolderGit2,
  Globe,
  Heart,
  Home,
  Info,
  Lock,
  Minus,
  Pencil,
  Pin,
  Plus,
  PlusCircle,
  Power,
  Radar,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldCheck,
  ShieldOff,
  ShieldPlus,
  Signal,
  Terminal,
  Trash2,
  User,
  X,
  Zap,
};

type ActiveView = 'home' | 'servers' | 'logs' | 'info';
type ServerTab = 'all' | 'favorites';

interface UiState {
  view: ActiveView;
  serverTab: ServerTab;
  profiles: VpnProfileProps[];
  favorites: Set<string>;
  selectedProfileId: string | null;
  filter: string;
  connection: ConnectionState;
  telemetry: NetworkTelemetry | null;
  profilePings: Record<string, number | null>;
  logs: ActivityLogEntry[];
  pendingDeleteId: string | null;
  errorBanner: string | null;
}

const FAV_STORAGE_KEY = 'ml2tp_favorites_v1';

function loadFavorites(): Set<string> {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveFavorites(favs: Set<string>): void {
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(Array.from(favs)));
  } catch {
    // ignore
  }
}

const state: UiState = {
  view: 'home',
  serverTab: 'all',
  profiles: [],
  favorites: loadFavorites(),
  selectedProfileId: null,
  filter: '',
  connection: {
    phase: 'disconnected',
    activeProfileId: null,
    activeProfileName: null,
    serverAddress: null,
    connectedSince: null,
    lastError: null,
  },
  telemetry: null,
  profilePings: {},
  logs: [],
  pendingDeleteId: null,
  errorBanner: null,
};

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing DOM element #${id}`);
  return node as T;
};

function refreshIcons(): void {
  createIcons({ icons: LUCIDE_ICONS });
}

function getSelectedProfile(): VpnProfileProps | null {
  if (state.profiles.length === 0) return null;
  if (state.selectedProfileId) {
    const found = state.profiles.find((p) => p.id === state.selectedProfileId);
    if (found) return found;
  }
  state.selectedProfileId = state.profiles[0].id;
  return state.profiles[0];
}

function getFilteredServers(): VpnProfileProps[] {
  const q = state.filter.trim().toLowerCase();
  return state.profiles.filter((p) => {
    if (state.serverTab === 'favorites' && !state.favorites.has(p.id)) {
      return false;
    }
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.serverAddress.toLowerCase().includes(q) ||
      p.regionLabel.toLowerCase().includes(q) ||
      getRegionFullName(p.regionLabel).toLowerCase().includes(q) ||
      p.username.toLowerCase().includes(q)
    );
  });
}

function switchView(next: ActiveView): void {
  state.view = next;
  const views: Record<ActiveView, HTMLElement> = {
    home: el('view-home'),
    servers: el('view-servers'),
    logs: el('view-logs'),
    info: el('view-info'),
  };

  for (const [key, node] of Object.entries(views)) {
    node.classList.toggle('hidden', key !== next);
  }

  document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((btn) => {
    const isActive = btn.dataset.nav === next;
    btn.classList.toggle('text-[#7B74FF]', isActive);
    btn.classList.toggle('text-slate-500', !isActive);
  });

  if (next === 'servers') renderServerList();
  if (next === 'logs') renderLogs();
  if (next === 'home') renderHome();
  if (next === 'info') refreshIcons();
}

function renderSignalBarsHtml(pingMs: number | null | undefined): string {
  let activeBars = 0;
  let colorClass = 'bg-slate-600';
  if (typeof pingMs === 'number') {
    if (pingMs <= 80) {
      activeBars = 3;
      colorClass = 'bg-emerald-400';
    } else if (pingMs <= 160) {
      activeBars = 2;
      colorClass = 'bg-amber-400';
    } else {
      activeBars = 1;
      colorClass = 'bg-rose-400';
    }
  }

  const b1 = activeBars >= 1 ? colorClass : 'bg-white/15';
  const b2 = activeBars >= 2 ? colorClass : 'bg-white/15';
  const b3 = activeBars >= 3 ? colorClass : 'bg-white/15';

  return `
    <span class="inline-flex items-end gap-[2px] h-3">
      <span class="w-[2.5px] h-[4px] rounded-full ${b1}"></span>
      <span class="w-[2.5px] h-[7px] rounded-full ${b2}"></span>
      <span class="w-[2.5px] h-[11px] rounded-full ${b3}"></span>
    </span>
  `;
}

function renderHome(): void {
  const pill = el('status-pill');
  const pillIcon = el('status-pill-icon');
  const pillText = el('status-pill-text');
  const heroStage = el('hero-stage');
  const worldMap = el('world-map-layer');
  const powerBtn = el('btn-power');
  const sonar1 = el('power-sonar-1');
  const sonar2 = el('power-sonar-2');
  const dialRing = el('power-dial-ring');
  const exitDot = el('home-exit-dot');

  const phase = state.connection.phase;

  heroStage.classList.remove(
    'hero-glow-idle',
    'hero-glow-connecting',
    'hero-glow-connected',
    'hero-glow-error',
  );

  if (phase === 'connected') {
    pill.className =
      'inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[12px] font-semibold tracking-wide transition-all duration-300 bg-[#2BB686] text-white shadow-[0_6px_22px_rgba(43,182,134,0.45)]';
    pillIcon.innerHTML = '<i data-lucide="shield-check" class="w-3.5 h-3.5"></i>';
    pillText.textContent = 'Protected';
    heroStage.classList.add('hero-glow-connected');
    worldMap.className =
      'absolute inset-x-0 top-1 bottom-6 text-emerald-300 transition-colors duration-500 flex items-center justify-center';
    powerBtn.classList.add('is-connected');
    sonar1.classList.remove('hidden');
    sonar2.classList.remove('hidden');
    dialRing.classList.add('hidden');
    exitDot.className = 'w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]';
  } else if (phase === 'connecting' || phase === 'disconnecting') {
    pill.className =
      'inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[12px] font-semibold tracking-wide transition-all duration-300 bg-[#7B74FF]/25 text-[#b4b0ff] border border-[#7B74FF]/50';
    pillIcon.innerHTML = '<i data-lucide="zap" class="w-3.5 h-3.5 animate-pulse"></i>';
    pillText.textContent = phase === 'connecting' ? 'Connecting...' : 'Disconnecting...';
    heroStage.classList.add('hero-glow-connecting');
    worldMap.className =
      'absolute inset-x-0 top-1 bottom-6 text-indigo-300 transition-colors duration-500 flex items-center justify-center';
    powerBtn.classList.remove('is-connected');
    sonar1.classList.add('hidden');
    sonar2.classList.add('hidden');
    dialRing.classList.remove('hidden');
    exitDot.className = 'w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse';
  } else if (phase === 'error') {
    pill.className =
      'inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[12px] font-semibold tracking-wide transition-all duration-300 bg-rose-500/20 text-rose-300 border border-rose-500/40';
    pillIcon.innerHTML = '<i data-lucide="alert-circle" class="w-3.5 h-3.5"></i>';
    pillText.textContent = 'Connection Failed';
    heroStage.classList.add('hero-glow-error');
    worldMap.className =
      'absolute inset-x-0 top-1 bottom-6 text-rose-300/60 transition-colors duration-500 flex items-center justify-center';
    powerBtn.classList.remove('is-connected');
    sonar1.classList.add('hidden');
    sonar2.classList.add('hidden');
    dialRing.classList.add('hidden');
    exitDot.className = 'w-1.5 h-1.5 rounded-full bg-rose-400';
  } else {
    pill.className =
      'inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-[12px] font-semibold tracking-wide transition-all duration-300 bg-white/[0.07] text-slate-300 border border-white/10';
    pillIcon.innerHTML = '<i data-lucide="shield-off" class="w-3.5 h-3.5"></i>';
    pillText.textContent = 'Not Protected';
    heroStage.classList.add('hero-glow-idle');
    worldMap.className =
      'absolute inset-x-0 top-1 bottom-6 text-slate-400/70 transition-colors duration-500 flex items-center justify-center';
    powerBtn.classList.remove('is-connected');
    sonar1.classList.add('hidden');
    sonar2.classList.add('hidden');
    dialRing.classList.add('hidden');
    exitDot.className = 'w-1.5 h-1.5 rounded-full bg-slate-500';
  }

  // Error banner
  const errBanner = el('home-error-banner');
  const errText = state.errorBanner ?? state.connection.lastError;
  if (errText) {
    errBanner.classList.remove('hidden');
    el('home-error-text').textContent = errText;
  } else {
    errBanner.classList.add('hidden');
  }

  renderFlagCarousel();
  refreshIcons();
}

function renderFlagCarousel(): void {
  const carousel = el('flag-carousel');
  const pillName = el('selected-pill-name');

  if (state.profiles.length === 0) {
    carousel.innerHTML = `
      <button id="btn-empty-add" class="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#7B74FF]/15 hover:bg-[#7B74FF]/25 border border-[#7B74FF]/40 text-[#a5a0ff] text-[12px] font-medium transition active:scale-95">
        <i data-lucide="plus" class="w-4 h-4"></i>
        <span>Add Your First L2TP Server</span>
      </button>
    `;
    pillName.textContent = 'No Servers Saved';
    document.getElementById('btn-empty-add')?.addEventListener('click', () => openProfileModal());
    return;
  }

  const selected = getSelectedProfile()!;
  const centerIdx = state.profiles.findIndex((p) => p.id === selected.id);
  pillName.textContent = `${selected.name} · ${getRegionFullName(selected.regionLabel)}`;

  // Show up to 7 flags centered on selected profile
  const total = state.profiles.length;
  const maxVisible = Math.min(7, total);
  const half = Math.floor(maxVisible / 2);

  const items: Array<{ profile: VpnProfileProps; offset: number }> = [];
  if (total <= 7) {
    for (let i = 0; i < total; i++) {
      items.push({ profile: state.profiles[i], offset: i - centerIdx });
    }
  } else {
    for (let d = -half; d <= half; d++) {
      const idx = (centerIdx + d + total) % total;
      items.push({ profile: state.profiles[idx], offset: d });
    }
  }

  carousel.innerHTML = items
    .map(({ profile, offset }) => {
      const abs = Math.abs(offset);
      const isCenter = offset === 0;
      const isActive =
        state.connection.phase === 'connected' && state.connection.activeProfileId === profile.id;

      const size = isCenter ? 44 : 32;
      const opacity = isCenter ? 'opacity-100' : abs === 1 ? 'opacity-70 hover:opacity-100' : abs === 2 ? 'opacity-45 hover:opacity-85' : 'opacity-25 hover:opacity-70';
      const ring = isActive
        ? 'ring-2 ring-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.55)] p-[3px] bg-[#07090d]'
        : isCenter
          ? 'ring-2 ring-white/85 shadow-[0_0_16px_rgba(255,255,255,0.22)] p-[3px] bg-[#07090d]'
          : 'ring-1 ring-white/10';

      return `
        <button data-select-flag="${escapeHtml(profile.id)}" title="${escapeHtml(profile.name)} (${escapeHtml(profile.serverAddress)})"
          class="flag-item rounded-full flex items-center justify-center cursor-pointer ${ring} ${opacity} ${isCenter ? 'scale-105' : 'scale-95 hover:scale-100'}">
          ${renderFlagSvg(profile.regionLabel || profile.name.slice(0, 2), size)}
        </button>
      `;
    })
    .join('');

  carousel.querySelectorAll<HTMLButtonElement>('[data-select-flag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.selectFlag;
      if (!id) return;
      state.selectedProfileId = id;
      renderFlagCarousel();
    });
  });
}

function renderServerList(): void {
  const container = el('server-list-container');
  const filtered = getFilteredServers();
  el('server-count-label').textContent = `${filtered.length} ${state.serverTab === 'favorites' ? 'FAVORITE' : 'SAVED'}`;

  // Segmented tab styles
  const tabAll = el('tab-all');
  const tabFav = el('tab-favorites');
  const activeTabCls =
    'py-1.5 rounded-full text-[12px] font-semibold transition-all duration-200 bg-gradient-to-r from-[#7B74FF] to-[#635BFF] text-white shadow-[0_4px_14px_rgba(116,107,255,0.4)]';
  const idleTabCls =
    'py-1.5 rounded-full text-[12px] font-medium transition-all duration-200 text-slate-400 hover:text-white';

  tabAll.className = state.serverTab === 'all' ? activeTabCls : idleTabCls;
  tabFav.className = state.serverTab === 'favorites' ? activeTabCls : idleTabCls;

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="flex flex-col items-center justify-center text-center py-12 px-4">
        <div class="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.06] flex items-center justify-center text-slate-500 mb-3">
          <i data-lucide="server" class="w-6 h-6"></i>
        </div>
        <p class="text-[13px] font-medium text-slate-300 mb-1">
          ${state.profiles.length === 0 ? 'No L2TP servers yet' : 'No matching servers'}
        </p>
        <p class="text-[11.5px] text-slate-500 mb-4">
          ${state.profiles.length === 0 ? 'Add your first L2TP/IPsec connection to get started.' : 'Try another search query or switch tabs.'}
        </p>
        ${
          state.profiles.length === 0
            ? `<button id="btn-list-empty-add" class="px-4 py-2 rounded-full bg-gradient-to-r from-[#7B74FF] to-[#5B52F5] text-white text-[12px] font-semibold shadow-[0_6px_18px_rgba(116,107,255,0.4)]">Add L2TP Server</button>`
            : ''
        }
      </div>
    `;
    document.getElementById('btn-list-empty-add')?.addEventListener('click', () => openProfileModal());
    refreshIcons();
    return;
  }

  container.innerHTML = filtered
    .map((p) => {
      const isSelected = state.selectedProfileId === p.id;
      const isActive =
        state.connection.phase === 'connected' && state.connection.activeProfileId === p.id;
      const isFav = state.favorites.has(p.id);
      const pingVal = state.profilePings[p.id];
      const pingText =
        pingVal === undefined ? '--' : pingVal === null ? 'fail' : `${pingVal}ms`;

      const borderCls = isActive
        ? 'border-emerald-400/50 bg-emerald-500/[0.07] shadow-[0_4px_20px_rgba(16,185,129,0.12)]'
        : isSelected
          ? 'border-[#7B74FF]/55 bg-[#151926]'
          : 'border-white/[0.06] bg-[#11141b]';

      return `
        <div data-card-id="${escapeHtml(p.id)}" class="server-card group rounded-2xl border ${borderCls} px-3.5 py-3 flex items-center justify-between gap-2.5 cursor-pointer">
          <div class="flex items-center gap-3 min-w-0 flex-1">
            <div class="relative shrink-0">
              ${renderFlagSvg(p.regionLabel || p.name.slice(0, 2), 34)}
              ${isActive ? '<span class="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#11141b]"></span>' : ''}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="text-[13px] font-semibold text-white truncate">${escapeHtml(p.name)}</span>
                ${isActive ? '<span class="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">LIVE</span>' : ''}
              </div>
              <div class="text-[11px] text-slate-500 truncate font-mono">${escapeHtml(p.serverAddress)} · ${escapeHtml(p.username)}</div>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <div class="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono">
              <span>${pingText}</span>
              ${renderSignalBarsHtml(pingVal)}
            </div>

            <button data-op="fav" data-id="${escapeHtml(p.id)}" title="Favorite" class="p-1 rounded-lg hover:bg-white/10 transition ${isFav ? 'text-[#7B74FF]' : 'text-slate-500 hover:text-slate-200'}">
              <i data-lucide="heart" class="w-3.5 h-3.5 ${isFav ? 'fill-[#7B74FF]' : ''}"></i>
            </button>

            <div class="hidden group-hover:flex items-center gap-0.5">
              <button data-op="ping" data-id="${escapeHtml(p.id)}" title="Ping" class="p-1 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-white/10 transition">
                <i data-lucide="radar" class="w-3.5 h-3.5"></i>
              </button>
              <button data-op="edit" data-id="${escapeHtml(p.id)}" title="Edit" class="p-1 rounded-lg text-slate-400 hover:text-[#9b96ff] hover:bg-white/10 transition">
                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
              </button>
              <button data-op="delete" data-id="${escapeHtml(p.id)}" title="Delete" class="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  refreshIcons();
}

function renderTelemetry(): void {
  const t = state.telemetry;
  if (!t) return;

  el('metric-down').textContent = formatBytesPerSec(t.downloadBps);
  el('metric-up').textContent = formatBytesPerSec(t.uploadBps);
  el('metric-ping').textContent = t.pingMs !== null ? `${t.pingMs} ms` : '-- ms';

  const exitText = el('home-exit-text');
  if (t.geo) {
    const place = [t.geo.city, t.geo.countryCode].filter(Boolean).join(', ');
    exitText.textContent = `${t.geo.ip}${place ? ` · ${place}` : ''}`;
    el('tel-ip').textContent = t.geo.ip;
    el('tel-location').textContent = [t.geo.city, t.geo.country].filter(Boolean).join(', ') || 'Unknown';
    el('tel-isp').textContent = `ISP: ${t.geo.isp}`;
  } else {
    exitText.textContent = state.connection.serverAddress ?? 'Direct network';
  }

  const qualityEl = el('tel-quality');
  qualityEl.textContent = t.quality.toUpperCase();
  const qColor =
    t.quality === 'excellent'
      ? 'text-emerald-400'
      : t.quality === 'good'
        ? 'text-sky-400'
        : t.quality === 'fair'
          ? 'text-amber-400'
          : 'text-rose-400';
  qualityEl.className = `text-[13px] font-semibold ${qColor}`;
  el('tel-jitter').textContent = t.jitterMs !== null ? `±${t.jitterMs}ms` : '--';
  el('tel-totals').textContent = `RX ${formatBytes(t.totalRxBytes)} · TX ${formatBytes(t.totalTxBytes)}`;
}

function renderUptime(): void {
  const node = el('home-uptime');
  if (state.connection.phase === 'connected' && state.connection.connectedSince) {
    node.textContent = formatDuration(Date.now() - state.connection.connectedSince);
  } else {
    node.textContent = '00:00:00';
  }
}

function renderLogs(): void {
  const container = el('log-container');
  if (state.logs.length === 0) {
    container.innerHTML = '<div class="text-slate-600">&gt;_ No activity logs yet.</div>';
    return;
  }

  container.innerHTML = state.logs
    .map((entry) => {
      const msgColor =
        entry.level === 'ok'
          ? 'text-emerald-400'
          : entry.level === 'warn'
            ? 'text-amber-300'
            : entry.level === 'error'
              ? 'text-rose-400'
              : 'text-slate-300';
      return `
        <div class="flex gap-1.5 leading-snug">
          <span class="text-slate-600 shrink-0">[${formatTimestamp(entry.timestamp)}]</span>
          <span class="text-[#8f89ff] shrink-0">[${escapeHtml(entry.source)}]</span>
          <span class="${msgColor} break-words">${escapeHtml(entry.message)}</span>
        </div>
      `;
    })
    .join('');

  container.scrollTop = container.scrollHeight;
}

// Modals
function isAnyModalOpen(): boolean {
  return (
    !el('profile-modal').classList.contains('hidden') ||
    !el('confirm-modal').classList.contains('hidden')
  );
}

function openProfileModal(profile?: VpnProfileProps): void {
  el('modal-title').textContent = profile ? `Edit · ${profile.name}` : 'New L2TP Profile';
  el<HTMLInputElement>('field-id').value = profile?.id ?? '';
  el<HTMLInputElement>('field-name').value = profile?.name ?? '';
  el<HTMLSelectElement>('field-region').value = (profile?.regionLabel || 'GB').toUpperCase();
  el<HTMLInputElement>('field-server').value = profile?.serverAddress ?? '';
  el<HTMLInputElement>('field-psk').value = profile?.preSharedKey ?? '';
  el<HTMLInputElement>('field-username').value = profile?.username ?? '';
  el<HTMLInputElement>('field-password').value = profile?.password ?? '';
  el<HTMLInputElement>('field-dns').value = profile?.dnsServer ?? '';
  el<HTMLInputElement>('field-split').checked = profile?.splitTunneling ?? false;

  el<HTMLInputElement>('field-psk').type = 'password';
  el<HTMLInputElement>('field-password').type = 'password';
  el('form-error').classList.add('hidden');
  el('profile-modal').classList.remove('hidden');
  refreshIcons();
  el<HTMLInputElement>('field-name').focus();
}

function closeProfileModal(): void {
  el('profile-modal').classList.add('hidden');
}

function openConfirmDelete(profile: VpnProfileProps): void {
  state.pendingDeleteId = profile.id;
  el('confirm-text').textContent = `Remove "${profile.name}" (${profile.serverAddress}) from SQLite and Windows VPN profiles?`;
  el('confirm-modal').classList.remove('hidden');
  refreshIcons();
}

function closeConfirmDelete(): void {
  state.pendingDeleteId = null;
  el('confirm-modal').classList.add('hidden');
}

// Actions
async function refreshProfiles(): Promise<void> {
  state.profiles = await window.ml2tp.listProfiles();
  if (state.profiles.length > 0 && !state.profiles.some((p) => p.id === state.selectedProfileId)) {
    state.selectedProfileId = state.connection.activeProfileId ?? state.profiles[0].id;
  }
  renderHome();
  if (state.view === 'servers') renderServerList();
}

async function toggleConnectSelected(): Promise<void> {
  const selected = getSelectedProfile();
  if (!selected) {
    openProfileModal();
    return;
  }
  await toggleConnectById(selected.id);
}

async function toggleConnectById(profileId: string): Promise<void> {
  state.errorBanner = null;
  state.selectedProfileId = profileId;

  if (state.connection.phase === 'connected' && state.connection.activeProfileId === profileId) {
    state.connection = await window.ml2tp.disconnectVpn();
  } else {
    state.connection = await window.ml2tp.connectProfile(profileId);
  }
  await refreshProfiles();
  pollTelemetry().catch(() => {});
}

async function pingById(profileId: string): Promise<void> {
  const res = await window.ml2tp.pingProfile(profileId);
  state.profilePings[profileId] = res.latencyMs;
  if (state.view === 'servers') renderServerList();
}

async function pollTelemetry(): Promise<void> {
  try {
    state.telemetry = await window.ml2tp.sampleTelemetry();
    renderTelemetry();
  } catch {
    // ignore transient poll failures
  }
}

function bindEvents(): void {
  // Window controls
  el('btn-min').addEventListener('click', () => window.ml2tp.windowMinimize());
  el('btn-close').addEventListener('click', () => window.ml2tp.windowClose());
  el('btn-pin').addEventListener('click', async () => {
    const pinned = await window.ml2tp.windowToggleAlwaysOnTop();
    el('btn-pin').classList.toggle('text-[#7B74FF]', pinned);
    el('btn-pin').classList.toggle('bg-[#7B74FF]/15', pinned);
  });

  el('btn-header-badge').addEventListener('click', () => switchView('servers'));
  el('btn-power').addEventListener('click', () => toggleConnectSelected());
  el('btn-selected-pill').addEventListener('click', () => switchView('servers'));
  el('btn-servers-back').addEventListener('click', () => switchView('home'));
  el('btn-info-back').addEventListener('click', () => switchView('home'));
  el('btn-add-from-list').addEventListener('click', () => openProfileModal());
  el('nav-btn-new').addEventListener('click', () => openProfileModal());

  // External GitHub links
  ['btn-open-github', 'btn-open-repo'].forEach((btnId) => {
    el(btnId).addEventListener('click', () => {
      const url = el(btnId).dataset.url;
      if (url) window.ml2tp.openExternal(url);
    });
  });

  // Disable right-click context menu on UI chrome
  window.addEventListener('contextmenu', (e) => {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName.toLowerCase();
    if (tag !== 'input' && tag !== 'textarea') {
      e.preventDefault();
    }
  });

  // Bottom navigation
  document.querySelectorAll<HTMLButtonElement>('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.nav as ActiveView | undefined;
      if (target) switchView(target);
    });
  });

  // Dismiss error
  el('btn-dismiss-error').addEventListener('click', () => {
    state.errorBanner = null;
    state.connection.lastError = null;
    renderHome();
  });

  // Search & tabs
  const searchInput = el<HTMLInputElement>('search-input');
  searchInput.addEventListener('input', () => {
    state.filter = searchInput.value;
    renderServerList();
  });

  el('tab-all').addEventListener('click', () => {
    state.serverTab = 'all';
    renderServerList();
  });
  el('tab-favorites').addEventListener('click', () => {
    state.serverTab = 'favorites';
    renderServerList();
  });

  // Server card interactions
  el('server-list-container').addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const opBtn = target.closest<HTMLButtonElement>('[data-op]');
    if (opBtn) {
      e.stopPropagation();
      const op = opBtn.dataset.op;
      const id = opBtn.dataset.id;
      if (!id) return;
      const profile = state.profiles.find((p) => p.id === id);
      if (!profile) return;

      if (op === 'fav') {
        if (state.favorites.has(id)) state.favorites.delete(id);
        else state.favorites.add(id);
        saveFavorites(state.favorites);
        renderServerList();
      } else if (op === 'ping') {
        pingById(id);
      } else if (op === 'edit') {
        openProfileModal(profile);
      } else if (op === 'delete') {
        openConfirmDelete(profile);
      }
      return;
    }

    const card = target.closest<HTMLElement>('[data-card-id]');
    if (card?.dataset.cardId) {
      state.selectedProfileId = card.dataset.cardId;
      switchView('home');
    }
  });

  el('server-list-container').addEventListener('dblclick', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLElement>('[data-card-id]');
    if (card?.dataset.cardId) {
      state.selectedProfileId = card.dataset.cardId;
      switchView('home');
      toggleConnectById(card.dataset.cardId);
    }
  });

  // Console / telemetry actions
  el('btn-refresh-geo').addEventListener('click', async () => {
    await window.ml2tp.refreshGeo();
    await pollTelemetry();
  });
  el('btn-clear-logs').addEventListener('click', async () => {
    await window.ml2tp.clearLogs();
    state.logs = [];
    renderLogs();
  });

  // Modal controls
  el('btn-close-modal').addEventListener('click', closeProfileModal);
  el('btn-cancel-modal').addEventListener('click', closeProfileModal);

  document.querySelectorAll<HTMLButtonElement>('[data-toggle-secret]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.toggleSecret;
      if (!targetId) return;
      const input = el<HTMLInputElement>(targetId);
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.innerHTML = `<i data-lucide="${show ? 'eye-off' : 'eye'}" class="w-3.5 h-3.5"></i>`;
      refreshIcons();
    });
  });

  el('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = el<HTMLInputElement>('field-id').value.trim();
    const payload = {
      name: el<HTMLInputElement>('field-name').value,
      regionLabel: el<HTMLSelectElement>('field-region').value,
      serverAddress: el<HTMLInputElement>('field-server').value,
      preSharedKey: el<HTMLInputElement>('field-psk').value,
      username: el<HTMLInputElement>('field-username').value,
      password: el<HTMLInputElement>('field-password').value,
      dnsServer: el<HTMLInputElement>('field-dns').value,
      splitTunneling: el<HTMLInputElement>('field-split').checked,
    };

    try {
      if (id) {
        await window.ml2tp.updateProfile({ id, ...payload });
        state.selectedProfileId = id;
      } else {
        const created = await window.ml2tp.createProfile(payload);
        state.selectedProfileId = created.id;
      }
      closeProfileModal();
      await refreshProfiles();
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const clean = raw.replace(/^Error invoking remote method '[^']+':\s*(?:DomainValidationError:\s*)?/i, '');
      el('form-error').textContent = clean;
      el('form-error').classList.remove('hidden');
    }
  });

  el('btn-confirm-cancel').addEventListener('click', closeConfirmDelete);
  el('btn-confirm-ok').addEventListener('click', async () => {
    if (!state.pendingDeleteId) return;
    const id = state.pendingDeleteId;
    closeConfirmDelete();
    if (state.connection.activeProfileId === id && state.connection.phase === 'connected') {
      await window.ml2tp.disconnectVpn();
    }
    await window.ml2tp.deleteProfile(id);
    state.favorites.delete(id);
    saveFavorites(state.favorites);
    await refreshProfiles();
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', async (e) => {
    if (e.key === 'Escape') {
      if (!el('profile-modal').classList.contains('hidden')) {
        closeProfileModal();
        return;
      }
      if (!el('confirm-modal').classList.contains('hidden')) {
        closeConfirmDelete();
        return;
      }
      if (state.view !== 'home') {
        switchView('home');
      }
      return;
    }

    if (isAnyModalOpen()) return;
    const tag = document.activeElement?.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    const list = state.profiles;
    const curIdx = list.findIndex((p) => p.id === state.selectedProfileId);

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'j') {
      if (list.length > 0) {
        e.preventDefault();
        state.selectedProfileId = list[(Math.max(0, curIdx) + 1) % list.length].id;
        renderHome();
        if (state.view === 'servers') renderServerList();
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'k') {
      if (list.length > 0) {
        e.preventDefault();
        state.selectedProfileId = list[(Math.max(0, curIdx) - 1 + list.length) % list.length].id;
        renderHome();
        if (state.view === 'servers') renderServerList();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      await toggleConnectSelected();
    } else if (e.key === 'n') {
      e.preventDefault();
      openProfileModal();
    } else if (e.key === 'e') {
      const sel = getSelectedProfile();
      if (sel) {
        e.preventDefault();
        openProfileModal(sel);
      }
    } else if (e.key === 'd') {
      const sel = getSelectedProfile();
      if (sel) {
        e.preventDefault();
        openConfirmDelete(sel);
      }
    } else if (e.key === 'p') {
      const sel = getSelectedProfile();
      if (sel) {
        e.preventDefault();
        await pingById(sel.id);
      }
    } else if (e.key === '/') {
      e.preventDefault();
      switchView('servers');
      searchInput.focus();
    } else if (e.key === 't') {
      e.preventDefault();
      const pinned = await window.ml2tp.windowToggleAlwaysOnTop();
      el('btn-pin').classList.toggle('text-[#7B74FF]', pinned);
      el('btn-pin').classList.toggle('bg-[#7B74FF]/15', pinned);
    }
  });
}

async function init(): Promise<void> {
  el('world-map-layer').innerHTML = buildDottedWorldMapSvg();
  refreshIcons();
  bindEvents();

  window.ml2tp.onConnectionStateChanged((nextState) => {
    state.connection = nextState;
    if (nextState.activeProfileId) {
      state.selectedProfileId = nextState.activeProfileId;
    }
    renderHome();
    if (state.view === 'servers') renderServerList();
    renderUptime();
  });

  window.ml2tp.onLogAppended((entry) => {
    state.logs.push(entry);
    if (state.logs.length > 120) state.logs.shift();
    if (state.view === 'logs') renderLogs();
  });

  const [profiles, connState, logs] = await Promise.all([
    window.ml2tp.listProfiles(),
    window.ml2tp.getConnectionState(),
    window.ml2tp.listLogs(80),
  ]);

  state.profiles = profiles;
  state.connection = connState;
  state.logs = logs;
  state.selectedProfileId = connState.activeProfileId ?? profiles[0]?.id ?? null;

  renderHome();
  renderUptime();

  pollTelemetry().catch(() => {});
  setInterval(() => {
    pollTelemetry().catch(() => {});
  }, 2500);
  setInterval(renderUptime, 1000);
}

init().catch((err) => {
  console.error('M.L2TP UI init failed:', err);
});
