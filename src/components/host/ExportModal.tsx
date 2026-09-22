import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import { X, FileSpreadsheet, Download, Check } from 'lucide-react';
import type { Room, Presenter, Participant, LeaderboardItem } from '../../types.ts';
import { getVoteCountsForRoom } from '../../lib/db.ts';

export type ExportSortOrder = 'presentation' | 'leaderboard' | 'name_asc' | 'name_desc';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  room: Room;
  presenters: Presenter[];
  participants: Participant[];
  leaderboardItems: LeaderboardItem[];
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  room,
  presenters,
  participants,
  leaderboardItems,
}) => {
  const [selectedOrder, setSelectedOrder] = useState<ExportSortOrder>('presentation');
  const [isExporting, setIsExporting] = useState(false);

  if (!isOpen) return null;

  const handleExport = async () => {
    try {
      setIsExporting(true);

      // Fetch accurate vote counts for all presenters
      const presenterIds = presenters.map((p) => p.id);
      const voteCounts = await getVoteCountsForRoom(room.id, presenterIds);

      // Map rows with true data
      const rows = leaderboardItems.map((item) => {
        const votes = voteCounts[item.id] ?? item.voteCount ?? 0;
        const avg = item.averageScore !== null ? Number(item.averageScore.toFixed(2)) : 0;
        const total = item.totalScore !== null ? Number(item.totalScore) : 0;
        const type = item.type === 'group' ? 'Group' : 'Individual';
        const members = item.members && item.members.length > 0 ? item.members.join(', ') : '—';
        return {
          rank: item.isLocked ? item.rank : 0,
          presentationNumber: item.orderIndex + 1,
          presenterName: item.name,
          type,
          members,
          averageScore: avg,
          totalScore: total,
          votesReceived: votes,
          isLocked: item.isLocked,
        };
      });

      // Sort rows based on selected order without altering app state
      const sortedRows = [...rows].sort((a, b) => {
        switch (selectedOrder) {
          case 'presentation':
            return a.presentationNumber - b.presentationNumber;
          case 'leaderboard':
            if (a.isLocked && !b.isLocked) return -1;
            if (!a.isLocked && b.isLocked) return 1;
            if (a.rank !== b.rank) return a.rank - b.rank;
            return a.presentationNumber - b.presentationNumber;
          case 'name_asc':
            return a.presenterName.localeCompare(b.presenterName, undefined, { sensitivity: 'base' });
          case 'name_desc':
            return b.presenterName.localeCompare(a.presenterName, undefined, { sensitivity: 'base' });
          default:
            return a.presentationNumber - b.presentationNumber;
        }
      });

      // Sheet 1: Results
      const resultsAoa = [
        ['Rank', 'Presentation #', 'Presenter / Title', 'Type', 'Members', 'Average Score', 'Total Score', 'Votes Received'],
        ...sortedRows.map((r) => [
          r.rank,
          r.presentationNumber,
          r.presenterName,
          r.type,
          r.members,
          r.averageScore,
          r.totalScore,
          r.votesReceived,
        ]),
      ];
      const ws1 = XLSX.utils.aoa_to_sheet(resultsAoa);
      ws1['!cols'] = [
        { wch: 8 },
        { wch: 16 },
        { wch: 26 },
        { wch: 14 },
        { wch: 32 },
        { wch: 15 },
        { wch: 13 },
        { wch: 16 },
      ];

      // Sheet 2: Session Summary
      const totalVotes = sortedRows.reduce((acc, r) => acc + r.votesReceived, 0);
      const summaryAoa = [
        ['Room Code', room.code],
        ['Number of Presentations', presenters.length],
        ['Number of Participants', participants.length],
        ['Total Votes', totalVotes],
        ['Created At', new Date(room.created_at).toLocaleString()],
        ['Ended At', room.ended_at ? new Date(room.ended_at).toLocaleString() : 'In Progress'],
      ];
      const ws2 = XLSX.utils.aoa_to_sheet(summaryAoa);
      ws2['!cols'] = [{ wch: 25 }, { wch: 30 }];

      // Build Workbook
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws1, 'Results');
      XLSX.utils.book_append_sheet(wb, ws2, 'Session Summary');

      // Save file
      const filename = `LiveVote_${room.code}_Results.xlsx`;
      XLSX.writeFile(wb, filename);

      onClose();
    } catch (err) {
      console.error('Failed to export Excel workbook:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const options: Array<{ id: ExportSortOrder; label: string }> = [
    { id: 'presentation', label: 'Presentation Order' },
    { id: 'leaderboard', label: 'Leaderboard Order' },
    { id: 'name_asc', label: 'Name — A → Z' },
    { id: 'name_desc', label: 'Name — Z → A' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs">
      <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-zinc-200 space-y-5 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-zinc-900 tracking-tight">EXPORT RESULTS</h3>
              <p className="text-[11px] text-zinc-500">LiveVote_{room.code}_Results.xlsx</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Options */}
        <div className="space-y-2">
          <label className="text-xs font-bold text-zinc-700 block">Choose order:</label>
          <div className="space-y-1.5">
            {options.map((opt) => {
              const isSelected = selectedOrder === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedOrder(opt.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all text-left ${
                    isSelected
                      ? 'bg-emerald-50/80 border-emerald-400 text-emerald-950 shadow-xs'
                      : 'bg-zinc-50/70 border-zinc-200/80 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-zinc-300 bg-white'
                      }`}
                    >
                      {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <span>{opt.label}</span>
                  </div>
                  {opt.id === 'presentation' && (
                    <span className="text-[10px] uppercase font-bold text-zinc-400 bg-zinc-100 px-1.5 py-0.5 rounded">
                      Default
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 pt-2 border-t border-zinc-100">
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="flex-1 py-2.5 px-4 rounded-xl border border-zinc-200 text-xs font-bold text-zinc-600 hover:bg-zinc-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-98 text-white text-xs font-bold shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Generating...' : 'Export Excel'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
