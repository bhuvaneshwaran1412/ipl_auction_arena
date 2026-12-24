import { useRef, useState } from 'react';
import { Download, FileText, Clock, Copy, Check } from 'lucide-react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { formatLakhs, getCountryFlag } from '../utils/formatters.js';

export default function ResultsView({ teams = [], cleanupAt }) {
  const cardRefs = useRef({});
  const [copiedTeam, setCopiedTeam] = useState(null);

  const handleCopyText = (team) => {
    const netSpent = team.netSpent ?? (12000 - (team.remaining_purse || 0));
    const squadValue =
      team.squadValue ?? (team.squad || []).reduce((sum, p) => sum + Number(p.sold_price || 0), 0);
    const lines = [
      `*${team.city} — IPL Auction Arena Squad*`,
      `Players: ${team.squadCount} (OS: ${team.overseasCount}) | Purse Left: ${formatLakhs(team.remaining_purse)} | Net Spent: ${formatLakhs(netSpent)} | Squad Value: ${formatLakhs(squadValue)}`,
      ''
    ];
    if (team.squad.length === 0) {
      lines.push('No players purchased.');
    } else {
      team.squad.forEach((p, idx) => {
        lines.push(`${idx + 1}. ${p.name} (${p.role}) — ${formatLakhs(p.sold_price)}`);
      });
    }
    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedTeam(team.team_code);
    setTimeout(() => setCopiedTeam(null), 2000);
  };

  const handleDownloadImage = async (team) => {
    const node = cardRefs.current[team.team_code];
    if (!node) return;
    const dataUrl = await toPng(node, { backgroundColor: '#0D1526', pixelRatio: 2 });
    const link = document.createElement('a');
    link.download = `${team.city}-Squad-IPL-Auction-Arena.png`;
    link.href = dataUrl;
    link.click();
  };

  const handleDownloadPDF = (team) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`${team.city} — Final Squad`, 14, 20);
    const netSpent = team.netSpent ?? (12000 - (team.remaining_purse || 0));
    const squadValue =
      team.squadValue ?? (team.squad || []).reduce((sum, p) => sum + Number(p.sold_price || 0), 0);
    doc.setFontSize(11);
    doc.text(
      `Players: ${team.squadCount} | Overseas: ${team.overseasCount} | Left: ${formatLakhs(team.remaining_purse)} | Net Spent: ${formatLakhs(netSpent)} | Squad Value: ${formatLakhs(squadValue)}`,
      14,
      29
    );

    let y = 40;
    doc.setFontSize(10);
    if (team.squad.length === 0) {
      doc.text('No players purchased.', 14, y);
    } else {
      team.squad.forEach((p, idx) => {
        if (y > 275) {
          doc.addPage();
          y = 20;
        }
        doc.text(
          `${idx + 1}. ${p.name} (${p.role}) — ${p.nationality} — ${formatLakhs(p.sold_price)}`,
          14,
          y
        );
        y += 7;
      });
    }
    doc.save(`${team.city}-Squad-IPL-Auction-Arena.pdf`);
  };

  const minsLeft = cleanupAt
    ? Math.max(0, Math.ceil((new Date(cleanupAt).getTime() - Date.now()) / 60000))
    : 10;

  return (
    <div className="space-y-5 animate-enter">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1526] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            Auction Complete — Final Squads
          </h2>
          <p className="text-xs text-slate-500">
            All 10 franchises shown equally. Post-auction trading stays open during the 10-minute window and updates squads live.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#060B16] border border-slate-200 dark:border-slate-800 text-cyan-400">
          <Clock className="w-3.5 h-3.5" />
          Expires in ~{minsLeft}m
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {teams.map((team) => (
          <div
            key={team.team_code}
            className="rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0D1526] overflow-hidden flex flex-col"
          >
            <div ref={(el) => { cardRefs.current[team.team_code] = el; }} className="flex-1 flex flex-col">
              <div
                className="px-4 py-3 flex items-center justify-between"
                style={{ backgroundColor: team.color, color: team.textColor }}
              >
                <div>
                  <h3 className="font-display font-bold text-lg">{team.city}</h3>
                  <p className="text-xs opacity-90">{team.ownerUsername || 'Unclaimed'}</p>
                </div>
                <div className="text-right text-[11px] font-display font-bold leading-tight space-y-0.5">
                  <div className="text-sm">Left: {formatLakhs(team.remaining_purse)}</div>
                  <div className="opacity-90">
                    Net Spent: {formatLakhs(team.netSpent ?? (12000 - (team.remaining_purse || 0)))}
                  </div>
                  <div className="opacity-90">
                    Squad Value:{' '}
                    {formatLakhs(
                      team.squadValue ??
                        (team.squad || []).reduce((sum, p) => sum + Number(p.sold_price || 0), 0)
                    )}
                  </div>
                </div>
              </div>

              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#080F1D] flex items-center justify-between text-xs text-slate-500">
                <span>Total Players: <strong className="text-slate-900 dark:text-white">{team.squadCount}</strong></span>
                <span>Overseas: <strong className="text-cyan-400">{team.overseasCount}</strong></span>
              </div>

              <div className="p-4 flex-1">
                {team.squad.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No players purchased.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {team.squad.map((p) => (
                      <li key={p.player_id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-800 dark:text-slate-200">
                          {getCountryFlag(p.country_code, p.nationality)} <strong>{p.name}</strong>{' '}
                          <span className="text-slate-500">({p.role})</span>
                        </span>
                        <span className="font-display font-bold text-sm tabular-nums text-emerald-400 shrink-0">
                          {formatLakhs(p.sold_price)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#080F1D] flex gap-2">
              <button
                onClick={() => handleCopyText(team)}
                className="touch-manipulation flex-1 py-2 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                {copiedTeam === team.team_code ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedTeam === team.team_code ? 'Copied' : 'Text'}
              </button>
              <button
                onClick={() => handleDownloadImage(team)}
                className="touch-manipulation flex-1 py-2 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Image
              </button>
              <button
                onClick={() => handleDownloadPDF(team)}
                className="touch-manipulation flex-1 py-2 px-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" /> PDF
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
