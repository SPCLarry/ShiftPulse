import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileUp,
  AlertTriangle,
  CopyCheck,
  Loader2,
  X,
  FileText,
} from 'lucide-react';
import { ImportResult, Paystub } from '../types';
import { parsePdfBuffer } from '../lib/pdfParser';
import { formatCurrency, formatShortDate } from '../lib/format';

interface PdfImportDropzoneProps {
  existingStubs: Paystub[];
  onImportComplete: (mergedStubs: Paystub[], results: ImportResult[]) => void;
  compact?: boolean;
}

export const PdfImportDropzone: React.FC<PdfImportDropzoneProps> = ({
  existingStubs,
  onImportComplete,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResults, setLastResults] = useState<ImportResult[] | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLoading(true);
    setError(null);

    try {
      let runningStubs = [...existingStubs];
      const results: ImportResult[] = [];

      for (const file of Array.from(fileList)) {
        if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
          results.push({
            fileName: file.name,
            pagesScanned: 0,
            stubsFound: 0,
            uniqueAdded: 0,
            duplicatesSkipped: 0,
            addedStubs: [],
            skippedStubs: [],
            warnings: ['Skipped non-PDF file. Please upload Paycor/paystub PDF documents.'],
          });
          continue;
        }
        const buffer = new Uint8Array(await file.arrayBuffer());
        const { result, mergedStubs } = await parsePdfBuffer(buffer, file.name, runningStubs);
        runningStubs = mergedStubs;
        results.push(result);
      }

      setLastResults(results);
      onImportComplete(runningStubs, results);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Failed to read PDF: ${err.message}`
          : 'Failed to parse the uploaded PDF file.'
      );
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const totalUniqueAdded = lastResults?.reduce((s, r) => s + r.uniqueAdded, 0) ?? 0;
  const totalDuplicates = lastResults?.reduce((s, r) => s + r.duplicatesSkipped, 0) ?? 0;
  const totalPages = lastResults?.reduce((s, r) => s + r.pagesScanned, 0) ?? 0;

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !loading && inputRef.current?.click()}
        className={`relative cursor-pointer rounded-2xl border-2 border-dashed transition-all ${
          dragging
            ? 'border-emerald-400 bg-emerald-500/10 scale-[1.01]'
            : 'border-slate-700/80 hover:border-emerald-500/60 bg-slate-900/60 hover:bg-slate-900/90'
        } ${compact ? 'px-4 py-3.5' : 'px-6 py-8 text-center'}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />

        {compact ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileUp className="h-5 w-5" />}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-100">
                  {loading ? 'Parsing paystub PDF(s)...' : 'Import Paystub PDF(s)'}
                </p>
                <p className="text-xs text-slate-400">
                  Single or multi-stub PDFs · Auto-deduplicates already imported stubs · 100% local
                </p>
              </div>
            </div>
            <span className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/20">
              Choose PDF
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 text-emerald-400 ring-1 ring-emerald-500/30">
              {loading ? <Loader2 className="h-7 w-7 animate-spin" /> : <FileUp className="h-7 w-7" />}
            </div>
            <div>
              <p className="text-base font-semibold text-slate-100">
                {loading
                  ? 'Scanning & extracting paystub data...'
                  : 'Drop Paystub PDF(s) here or tap to browse'}
              </p>
              <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
                Supports single paystubs and combined multi-page Paycor PDFs (like{' '}
                <span className="text-slate-200 font-medium">AllPayStubs.pdf</span>). Duplicate
                stubs are automatically detected and skipped.
              </p>
            </div>
            <span className="mt-1 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-emerald-500/20">
              <FileText className="h-3.5 w-3.5" /> Select PDF File(s)
            </span>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => setError(null)}
            className="text-rose-300 hover:text-rose-100"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {lastResults && (
        <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  totalUniqueAdded > 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-amber-500/15 text-amber-400'
                }`}
              >
                {totalUniqueAdded > 0 ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <CopyCheck className="h-5 w-5" />
                )}
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-100">
                  {totalUniqueAdded > 0
                    ? `Imported ${totalUniqueAdded} unique pay stub${totalUniqueAdded === 1 ? '' : 's'}`
                    : 'No new pay stubs added — all found stubs were already imported'}
                </h4>
                <div className="mt-1.5 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-lg bg-slate-800 px-2.5 py-1 text-slate-300">
                    {totalPages} page{totalPages === 1 ? '' : 's'} scanned
                  </span>
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-300">
                    +{totalUniqueAdded} unique imported
                  </span>
                  {totalDuplicates > 0 && (
                    <span className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-medium text-amber-300">
                      {totalDuplicates} duplicate{totalDuplicates === 1 ? '' : 's'} skipped
                    </span>
                  )}
                </div>

                {lastResults.some((r) => r.addedStubs.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {lastResults.flatMap((r) =>
                      r.addedStubs.map((s) => (
                        <span
                          key={s.id}
                          className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 tabular-nums"
                        >
                          {formatShortDate(s.payDate)} · {formatCurrency(s.netPay)} net
                        </span>
                      ))
                    )}
                  </div>
                )}

                {lastResults.some((r) => r.warnings.length > 0) && (
                  <div className="mt-2 space-y-1">
                    {lastResults.flatMap((r) =>
                      r.warnings.map((w, idx) => (
                        <p key={`${r.fileName}-${idx}`} className="text-xs text-amber-300">
                          • {r.fileName}: {w}
                        </p>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={() => setLastResults(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              aria-label="Close import summary"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
