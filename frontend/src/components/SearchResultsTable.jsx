import { useState, useEffect } from "react";
import { Trash2, Pencil, CheckCircle2, XCircle, ChevronLeft, ChevronRight, RotateCcw, Search, X } from "lucide-react";

// Shared results grid used by both Capture WE/PE Title and Standard
// Authorisation (and any future module that needs the same grid+actions
// pattern) - `columns` is an array of [label, getValue(row, index)] pairs
// so each module supplies its own field set while sharing the exact same
// rendering, status-badge styling, and action-button behaviour instead of
// maintaining parallel copies that can quietly drift apart.
//
// Action buttons: Edit and Delete always show if their handlers are
// passed; Approve/Reject only show if onApprove/onReject are supplied at
// all (so a module that doesn't have an approval workflow simply omits
// those props and gets no Approve/Reject buttons, rather than needing a
// separate table component).
//
// renderActions(row) is an optional per-row override: when it returns a
// non-null value for a given row, that's rendered in the Action cell
// instead of the default icon block below - used by modules (e.g. Capture
// WE/PE Title) that need different actions depending on the row's own
// status (Approved vs Pending/Rejected) rather than the same fixed set of
// icons on every row. Returning null/undefined for a row falls back to the
// default icons, so a module can override just some rows if needed.
//
// hideActionColumn removes the Action <th>/<td> entirely (not just its
// contents) - used by Capture WE/PE Title's Search tab when its Status
// filter is "All", where no action makes sense across a mixed-status list.
//
// Each columns entry may be [label, getValue] or [label, getValue,
// className] - the optional 3rd element is applied to both the <th> and
// every <td> in that column, so a caller can size/target specific columns
// with CSS without relying on nth-child positions (which break as soon as
// columns are added/removed/reordered, e.g. per a filter selection).
function SearchResultsTable({
  results,
  columns,
  onDelete,
  onEdit,
  onApprove,
  onReject,
  renderActions,
  hideActionColumn,
  hideQuickSearch,
  searched,
  pageSize,
}) {
  const [currentPage, setCurrentPage] = useState(1);
  const [quickFilter, setQuickFilter] = useState("");
  const [localPageSize, setLocalPageSize] = useState(pageSize || 5);

  // Sync localPageSize when pageSize prop changes
  useEffect(() => {
    setLocalPageSize(pageSize || 5);
  }, [pageSize]);

  // Reset pagination and quick filter whenever results change
  useEffect(() => {
    setCurrentPage(1);
    setQuickFilter("");
  }, [results]);

  const safeResults = Array.isArray(results) ? results : [];

  if (safeResults.length === 0) {
    if (!searched) return null;
    return <div className="results-placeholder">Data Not Available</div>;
  }

  // Filter results live based on typed search query across all displayed column values
  const filteredResults = safeResults.filter((row) => {
    if (!quickFilter.trim()) return true;
    const searchTerms = quickFilter.toLowerCase().trim().split(/\s+/).filter(Boolean);

    return searchTerms.every((term) =>
      columns.some(([, getValue]) => {
        try {
          const val = getValue(row, 0);
          return val != null && String(val).toLowerCase().includes(term);
        } catch {
          return false;
        }
      })
    );
  });

  const totalFilteredCount = filteredResults.length;
  const effectivePageSize = localPageSize;
  const isPaginated = effectivePageSize > 0 && totalFilteredCount > effectivePageSize;

  // Uniform pagination calculation: 10 records on every page
  let totalPages = 1;
  let safeCurrentPage = 1;
  let startIndex = 0;
  let endIndex = totalFilteredCount;

  if (isPaginated) {
    totalPages = Math.ceil(totalFilteredCount / effectivePageSize);
    safeCurrentPage = Math.min(Math.max(currentPage, 1), totalPages);
    startIndex = (safeCurrentPage - 1) * effectivePageSize;
    endIndex = Math.min(startIndex + effectivePageSize, totalFilteredCount);
  }

  const displayResults = isPaginated ? filteredResults.slice(startIndex, endIndex) : filteredResults;

  // Sliding window pagination: display max 2 numeric page buttons at a time
  const getVisiblePageNumbers = (current, total, maxVisible = 2) => {
    if (total <= maxVisible) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    let start = current;
    if (start + maxVisible - 1 > total) {
      start = total - maxVisible + 1;
    }
    start = Math.max(1, start);
    return Array.from({ length: maxVisible }, (_, i) => start + i);
  };

  const pageNumbers = getVisiblePageNumbers(safeCurrentPage, totalPages, 2);

  return (
    <div className="results-table-wrapper">
      {!hideQuickSearch && (
        <div className="results-table-header">
          <div className="results-header-left">
            <div className="quick-search-wrapper">
              <Search size={14} className="quick-search-icon" />
              <input
                type="text"
                className="quick-search-input"
                placeholder="Quick search..."
                value={quickFilter}
                onChange={(e) => {
                  setQuickFilter(e.target.value);
                  setCurrentPage(1);
                }}
              />
              {quickFilter && (
                <button
                  type="button"
                  className="quick-search-clear"
                  onClick={() => {
                    setQuickFilter("");
                    setCurrentPage(1);
                  }}
                  title="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="page-size-selector">
              <label className="page-size-label">Show</label>
              <select
                className="page-size-select"
                value={localPageSize}
                onChange={(e) => {
                  setLocalPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
              >
                {[5, 10, 25, 50].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
              <span className="page-size-suffix">entries</span>
            </div>
          </div>

          {quickFilter && (
            <div className="quick-search-count">
              Found {totalFilteredCount} matching {totalFilteredCount === 1 ? "record" : "records"}
            </div>
          )}
        </div>
      )}

      <div className="results-table-scroll">
        {totalFilteredCount === 0 ? (
          <div className="results-placeholder" style={{ padding: "24px" }}>
            No records matching "{quickFilter}"
          </div>
        ) : (
          <table className="results-table">
            <thead>
              <tr>
                {columns.map(([label, , className]) => (
                  <th key={label} className={className}>{label}</th>
                ))}
                {!hideActionColumn && <th className="col-action">Action</th>}
              </tr>
            </thead>
            <tbody>
              {displayResults.map((row, index) => {
                const actualIndex = startIndex + index;
                const customActions = renderActions ? renderActions(row) : null;
                return (
                  <tr key={row.id}>
                    {columns.map(([label, getValue, className]) => {
                      if (label === "Status") {
                        return (
                          <td key={label} className={className}>
                            <span className={"status-badge status-" + (row.status || "").toLowerCase()}>
                              {row.status}
                            </span>
                          </td>
                        );
                      }
                      const value = getValue(row, actualIndex);
                      const displayVal = value == null || value === "" ? "NA" : value;
                      return (
                        <td key={label} className={className} title={typeof displayVal === "string" ? displayVal : undefined}>
                          {displayVal}
                        </td>
                      );
                    })}
                    {!hideActionColumn && (
                      <td className="col-action">
                        {customActions ? (
                          customActions
                        ) : (
                          <div className="action-icons">
                            {onApprove && (
                              <button className="action-icon-btn action-approve" title="Approve" onClick={() => onApprove(row)}>
                                <CheckCircle2 size={15} />
                              </button>
                            )}
                            {onReject && (
                              <button className="action-icon-btn action-reject" title="Reject" onClick={() => onReject(row)}>
                                <XCircle size={15} />
                              </button>
                            )}
                            {onEdit && (
                              <button className="action-icon-btn action-edit" title="Edit" onClick={() => onEdit(row)}>
                                <Pencil size={15} />
                              </button>
                            )}
                            {onDelete && (
                              <button className="action-icon-btn action-delete" title="Delete" onClick={() => onDelete(row)}>
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {isPaginated && totalFilteredCount > 0 && (
        <div className="pagination-bar">
          <div className="pagination-info">
            Showing {startIndex + 1}-{endIndex} of {totalFilteredCount} records (Page {safeCurrentPage} of {totalPages})
          </div>
          <div className="pagination-controls">
            <button
              type="button"
              className="pagination-btn pagination-btn-back"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage(1)}
              title="Go back to First Page"
            >
              <RotateCcw size={13} /> Back
            </button>

            <button
              type="button"
              className="pagination-btn pagination-btn-prev"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
              title="Previous Page"
            >
              <ChevronLeft size={14} /> Prev
            </button>

            <div className="pagination-numbers">
              {pageNumbers.map((num) => (
                <button
                  key={num}
                  type="button"
                  className={`pagination-number-btn ${num === safeCurrentPage ? "active" : ""}`}
                  onClick={() => setCurrentPage(num)}
                >
                  {num}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="pagination-btn pagination-btn-next"
              disabled={safeCurrentPage === totalPages}
              onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
              title="Next Page"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default SearchResultsTable;
