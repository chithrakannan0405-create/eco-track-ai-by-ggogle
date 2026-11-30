import React, { useMemo, useState } from 'react';
import {
  Search,
  Download,
  CheckCircle2,
  Trash2,
  Eye,
  X,
  ScanLine,
} from 'lucide-react';
import {
  WASTE_CATEGORIES,
  type AppRoute,
  type WasteScanRecord,
} from '../types/waste';
import { confirmDisposalAndAwardBonus, deleteScanRecord } from '../services/firestoreService';
import { formatScansCsv } from '../utils/ecoLogic';

interface ScanHistoryProps {
  userId: string;
  scans: WasteScanRecord[];
  onNavigate: (route: AppRoute) => void;
}

export const ScanHistory: React.FC<ScanHistoryProps> = ({ userId, scans, onNavigate }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'pending'>('all');
  const [selectedScan, setSelectedScan] = useState<WasteScanRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filteredScans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scans.filter((scan) => {
      if (categoryFilter !== 'ALL' && scan.materialCategory !== categoryFilter) {
        return false;
      }
      if (statusFilter === 'confirmed' && !scan.disposalConfirmed) return false;
      if (statusFilter === 'pending' && scan.disposalConfirmed) return false;
      if (!q) return true;
      return (
        scan.identifiedObject.toLowerCase().includes(q) ||
        scan.materialCategory.toLowerCase().includes(q) ||
        scan.disposalMethod.toLowerCase().includes(q)
      );
    });
  }, [scans, searchQuery, categoryFilter, statusFilter]);

  const handleConfirmDisposal = async (scan: WasteScanRecord) => {
    setActionError(null);
    setBusyId(scan.id);
    try {
      await confirmDisposalAndAwardBonus(userId, scan);
      if (selectedScan?.id === scan.id) {
        setSelectedScan({ ...scan, disposalConfirmed: true });
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to confirm disposal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (scanId: string) => {
    setActionError(null);
    setBusyId(scanId);
    try {
      await deleteScanRecord(scanId);
      if (selectedScan?.id === scanId) {
        setSelectedScan(null);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete scan.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const csv = formatScansCsv(filteredScans);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ecotrack-scans-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="text-lg font-bold text-[#111C16]">Scan History</h1>
            <p className="text-xs text-[#5D6E64]">
              Review past classifications, verify disposals for bonus points, or export records
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredScans.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CBD5CD] bg-white text-xs font-semibold text-[#111C16] hover:bg-[#F6F8F6] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-5">
          <div className="md:col-span-5 relative">
            <label htmlFor="history-search" className="sr-only">
              Search scan history
            </label>
            <Search
              className="w-4 h-4 text-[#6B7B71] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="history-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search object, material, or disposal..."
              className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] placeholder:text-[#7D8C82] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
            />
          </div>

          <div className="md:col-span-4">
            <label htmlFor="category-filter" className="sr-only">
              Filter by material category
            </label>
            <select
              id="category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
            >
              <option value="ALL">All 11 Material Categories</option>
              {WASTE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 grid grid-cols-3 gap-1 p-1 bg-[#EEF2EE] rounded-lg">
            {(['all', 'confirmed', 'pending'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`py-1.5 px-2 text-xs font-medium rounded-md capitalize cursor-pointer whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-white text-[#143D2B] shadow-xs'
                    : 'text-[#4A5A50] hover:text-[#111C16]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {actionError && (
          <p role="alert" className="mb-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {actionError}
          </p>
        )}

        {filteredScans.length === 0 ? (
          <div className="py-14 text-center">
            <p className="text-sm font-semibold text-[#111C16]">
              {scans.length === 0 ? 'No waste scans recorded yet' : 'No scans match your filters'}
            </p>
            <p className="text-xs text-[#5D6E64] mt-1 mb-5">
              {scans.length === 0
                ? 'Start scanning waste items to build your classification ledger and earn eco-points.'
                : 'Try clearing your search term or selecting All Material Categories.'}
            </p>
            {scans.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('/scanner')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1A4D36] cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5" aria-hidden="true" />
                Scan First Item
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5EBE6] text-xs font-semibold text-[#5D6E64] bg-[#FAFBF9]">
                  <th scope="col" className="py-3 px-4">Item &amp; Material</th>
                  <th scope="col" className="py-3 px-3">Recyclability</th>
                  <th scope="col" className="py-3 px-3 text-right">Confidence</th>
                  <th scope="col" className="py-3 px-3 text-right">Points</th>
                  <th scope="col" className="py-3 px-3">Disposal</th>
                  <th scope="col" className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EE] text-sm">
                {filteredScans.map((scan) => (
                  <tr key={scan.id} className="hover:bg-[#FAFBF9] transition-colors">
                    <td className="py-3 px-4">
                      <p className="font-medium text-[#111C16] truncate max-w-[240px]">
                        {scan.identifiedObject}
                      </p>
                      <p className="text-xs text-[#5D6E64] mt-0.5">
                        {scan.materialCategory}
                        {scan.createdAt
                          ? ` · ${scan.createdAt.toLocaleDateString()}`
                          : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#2A3B31] whitespace-nowrap">
                      {scan.recyclability}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#4A5A50]">
                      {scan.confidenceScore}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#143D2B]">
                      +{scan.pointsAwarded}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {scan.disposalConfirmed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === scan.id}
                          onClick={() => void handleConfirmDisposal(scan)}
                          className="px-2.5 py-1 rounded-md bg-[#EEF4F0] text-[#143D2B] text-xs font-semibold hover:bg-[#DFEBE3] disabled:opacity-50 cursor-pointer"
                        >
                          {busyId === scan.id ? 'Saving...' : 'Confirm Disposal'}
                        </button>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedScan(scan)}
                          aria-label={`Inspect ${scan.identifiedObject}`}
                          className="p-1.5 rounded-md text-[#4A5A50] hover:text-[#143D2B] hover:bg-[#EEF2EE] cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === scan.id}
                          onClick={() => void handleDelete(scan.id)}
                          aria-label={`Delete ${scan.identifiedObject}`}
                          className="p-1.5 rounded-md text-[#5D6E64] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Scan Detail Modal */}
      {selectedScan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="scan-modal-title"
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#DCE3DD] rounded-xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-4 border-b border-[#EEF2EE] pb-3">
              <div>
                <p className="text-xs font-semibold text-[#15803D]">
                  {selectedScan.materialCategory} · {selectedScan.recyclability}
                </p>
                <h2 id="scan-modal-title" className="text-xl font-bold text-[#111C16] mt-0.5">
                  {selectedScan.identifiedObject}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedScan(null)}
                aria-label="Close scan details"
                className="p-1.5 rounded-lg text-[#4A5A50] hover:bg-[#EEF2EE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs bg-[#FAFBF9] border border-[#E5EBE6] rounded-lg p-3">
              <div>
                <span className="text-[#5D6E64] block">Confidence</span>
                <span className="font-mono tabular-nums font-semibold text-[#111C16]">
                  {selectedScan.confidenceScore}%
                </span>
              </div>
              <div>
                <span className="text-[#5D6E64] block">Points Awarded</span>
                <span className="font-mono tabular-nums font-semibold text-[#143D2B]">
                  +{selectedScan.pointsAwarded} pts
                </span>
              </div>
              <div>
                <span className="text-[#5D6E64] block">CO2 Diverted</span>
                <span className="font-mono tabular-nums font-semibold text-[#15803D]">
                  {selectedScan.co2SavedKg.toFixed(2)} kg
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#5D6E64] mb-1">Explanation</h3>
              <p className="text-sm text-[#111C16] leading-relaxed">{selectedScan.explanation}</p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#5D6E64] mb-1">Recommended Disposal</h3>
              <p className="text-sm text-[#111C16] leading-relaxed">{selectedScan.disposalMethod}</p>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#5D6E64] mb-1">Reuse Suggestions</h3>
              <ul className="list-disc pl-4 text-sm text-[#2A3B31] space-y-1">
                {selectedScan.reuseSuggestions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#5D6E64] mb-1">Environmental Tips</h3>
              <ul className="list-disc pl-4 text-sm text-[#2A3B31] space-y-1">
                {selectedScan.environmentalTips.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
