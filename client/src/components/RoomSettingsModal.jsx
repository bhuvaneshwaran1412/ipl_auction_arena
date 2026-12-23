import { useState } from 'react';
import { X } from 'lucide-react';

export default function RoomSettingsModal({ settings, onSave, onClose }) {
  const [bidTimerSec, setBidTimerSec] = useState(settings?.bidTimerSec ?? 10);
  const [minSquad, setMinSquad] = useState(settings?.minSquad ?? 18);
  const [maxSquad, setMaxSquad] = useState(settings?.maxSquad ?? 25);
  const [maxPlayerPriceCr, setMaxPlayerPriceCr] = useState(
    settings?.maxPlayerPrice > 0 ? String(settings.maxPlayerPrice / 100) : ''
  );
  const [lateJoin, setLateJoin] = useState(settings?.lateJoin ?? true);
  const [error, setError] = useState('');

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
      </div>
    </div>
  );
}
