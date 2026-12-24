import { useState } from 'react';
import { X, Shield, Download, RefreshCw, Upload } from 'lucide-react';
import { API_URL } from '../context/SocketContext.jsx';

export default function RoomSettingsModal({ settings, onSave, onClose }) {
  const [bidTimerSec, setBidTimerSec] = useState(settings?.bidTimerSec ?? 10);
  const [minSquad, setMinSquad] = useState(settings?.minSquad ?? 18);
  const [maxSquad, setMaxSquad] = useState(settings?.maxSquad ?? 25);
  const [maxPlayerPriceCr, setMaxPlayerPriceCr] = useState(
    settings?.maxPlayerPrice > 0 ? String(settings.maxPlayerPrice / 100) : ''
  );
  const [lateJoin, setLateJoin] = useState(settings?.lateJoin ?? true);
  const [error, setError] = useState('');

  // App-admin-only backup controls (authenticated strictly by server-side ADMIN_SECRET)
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminSecret, setAdminSecret] = useState('');
  const [adminData, setAdminData] = useState(null);
  const [adminStatus, setAdminStatus] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);

  const adminFetch = async (pathSuffix, opts = {}) => {
    const res = await fetch(`${API_URL}/api/admin/backups${pathSuffix}`, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        'x-admin-secret': adminSecret,
        ...(opts.headers || {})
      }
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `Request failed (${res.status})`);
    }
    return res;
  };

  const handleUnlockAdmin = async () => {
    setAdminBusy(true);
    setAdminStatus('');
    try {
      const res = await adminFetch('');
      setAdminData(await res.json());
    } catch (err) {
      setAdminData(null);
      setAdminStatus(err.message);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleManualBackup = async () => {
    setAdminBusy(true);
    setAdminStatus('');
    try {
      const res = await adminFetch('/run', { method: 'POST' });
      const data = await res.json();
      setAdminStatus(`Backup verified: ${data.filename} (${Math.round((data.sizeBytes || 0) / 1024)} KB)`);
      const dash = await adminFetch('');
      setAdminData(await dash.json());
    } catch (err) {
      setAdminStatus(err.message);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleDownloadLatest = async () => {
    setAdminBusy(true);
    setAdminStatus('');
    try {
      const res = await adminFetch('/latest/download', { headers: {} });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = adminData?.files?.[0] || 'ipl-auction-backup.iplb.enc';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setAdminStatus(err.message);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleRestoreLatest = async () => {
    const latestFile = adminData?.files?.[0];
    if (!latestFile) return;
    if (!confirm(`Restore entire database from ${latestFile}? Active users will be temporarily paused.`)) return;
    setAdminBusy(true);
    setAdminStatus('');
    try {
      const res = await adminFetch('/restore', {
        method: 'POST',
        body: JSON.stringify({
          filename: latestFile,
          confirmToken: 'RESTORE_AUCTION_DB',
          allowOverwriteNewer: false
        })
      });
      const data = await res.json();
      setAdminStatus(`Restored cleanly (SHA ${data.sha256?.slice(0, 10)}...)`);
    } catch (err) {
      setAdminStatus(err.message);
    } finally {
      setAdminBusy(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await onSave({
        bidTimerSec: Number(bidTimerSec),
        minSquad: Number(minSquad),
        maxSquad: Number(maxSquad),
        maxPlayerPrice: maxPlayerPriceCr ? Math.round(Number(maxPlayerPriceCr) * 100) : 0,
        lateJoin
      });
      onClose();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Room Settings
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Normal Auction Timer (seconds)
            </label>
            <input
              type="number"
              min={5}
              max={60}
              value={bidTimerSec}
              onChange={(e) => setBidTimerSec(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#060B16] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Min Squad Size
              </label>
              <input
                type="number"
                min={1}
                max={25}
                value={minSquad}
                onChange={(e) => setMinSquad(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#060B16] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Max Squad Size
              </label>
              <input
                type="number"
                min={minSquad}
                max={35}
                value={maxSquad}
                onChange={(e) => setMaxSquad(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#060B16] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Max Purse per Player (Cr, optional)
            </label>
            <input
              type="number"
              min={1}
              max={120}
              step="0.5"
              placeholder="No limit (e.g. 25)"
              value={maxPlayerPriceCr}
              onChange={(e) => setMaxPlayerPriceCr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#060B16] px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#060B16] cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">Allow Late Joining</div>
              <div className="text-xs text-slate-500">New users can claim empty teams mid-auction</div>
            </div>
            <input
              type="checkbox"
              checked={lateJoin}
              onChange={(e) => setLateJoin(e.target.checked)}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-semibold text-xs"
            >
              Save Settings
            </button>
          </div>
        </form>

        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setShowAdminPanel((v) => !v)}
            className="text-[11px] font-medium text-slate-500 hover:text-slate-300 inline-flex items-center gap-1"
          >
            <Shield className="w-3 h-3" />
            {showAdminPanel ? 'Hide App Admin Backups' : 'App Admin Backups'}
          </button>

          {showAdminPanel && (
            <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#060B16] p-3 space-y-2.5 text-xs">
              {!adminData ? (
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={adminSecret}
                    onChange={(e) => setAdminSecret(e.target.value)}
                    placeholder="App Admin Secret"
                    className="flex-1 rounded-md border border-slate-700 bg-[#0D1526] px-2.5 py-1.5 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={handleUnlockAdmin}
                    disabled={adminBusy || !adminSecret}
                    className="px-3 py-1.5 rounded-md bg-cyan-400 text-slate-950 font-semibold text-xs disabled:opacity-40"
                  >
                    Unlock
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={handleManualBackup}
                      disabled={adminBusy}
                      className="px-2.5 py-1.5 rounded-md bg-emerald-500 text-slate-950 font-semibold text-[11px] inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Run Backup
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadLatest}
                      disabled={adminBusy || !adminData.files?.length}
                      className="px-2.5 py-1.5 rounded-md border border-slate-700 text-slate-200 text-[11px] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Download className="w-3 h-3" /> Download Latest
                    </button>
                    <button
                      type="button"
                      onClick={handleRestoreLatest}
                      disabled={adminBusy || !adminData.files?.length}
                      className="px-2.5 py-1.5 rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Upload className="w-3 h-3" /> Restore Latest
                    </button>
                  </div>

                  <div className="text-[11px] text-slate-400 space-y-1 max-h-28 overflow-y-auto">
                    <div>
                      Target: <span className="font-mono text-slate-200">{adminData.storageTarget}</span> · Stored:{' '}
                      <span className="font-mono text-slate-200">{adminData.files?.length || 0}</span>
                    </div>
                    {adminData.history?.slice(0, 5).map((h) => (
                      <div key={h.id} className="flex justify-between gap-2 text-[10px] border-t border-slate-800/70 pt-1">
                        <span className="uppercase font-mono text-slate-300">
                          {h.trigger_type} ·{' '}
                          <span className={h.status === 'success' ? 'text-emerald-400' : 'text-amber-400'}>
                            {h.status}
                          </span>
                        </span>
                        <span className="text-slate-500 truncate">{h.filename || h.error_message || ''}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {adminStatus && <div className="text-[11px] text-cyan-400">{adminStatus}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
