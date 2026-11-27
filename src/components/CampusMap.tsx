import React, { useState } from 'react';
import { Building2, MapPin, ZoomIn, ZoomOut } from 'lucide-react';
import type { CampusLocation } from '../types';

export interface MapLocationItem extends CampusLocation {
  activeIssueCount?: number;
}

interface CampusMapProps {
  locations: MapLocationItem[];
  selectedLocationId?: string | null;
  onSelectLocation?: (location: MapLocationItem) => void;
  placementMode?: boolean;
  placedCoords?: { mapX: number; mapY: number } | null;
  onPlaceCoords?: (coords: { mapX: number; mapY: number }) => void;
}

const TYPE_FILTERS = ['All', 'Classroom', 'Laboratory', 'Library', 'Canteen', 'Hostel', 'Washroom', 'Building'] as const;

export function CampusMap({
  locations,
  selectedLocationId,
  onSelectLocation,
  placementMode = false,
  placedCoords,
  onPlaceCoords,
}: CampusMapProps) {
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [zoom, setZoom] = useState<number>(1);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const filtered = locations.filter(
    (l) => typeFilter === 'All' || l.type === typeFilter
  );

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!placementMode || !onPlaceCoords) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const mapX = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const mapY = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    onPlaceCoords({
      mapX: Math.min(95, Math.max(5, mapX)),
      mapY: Math.min(92, Math.max(8, mapY)),
    });
  };

  return (
    <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
          <Building2 className="w-4 h-4 text-blue-700" aria-hidden="true" />
          <span>
            {placementMode
              ? 'Click anywhere on the campus map to place the new location marker'
              : 'Interactive Campus Map'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!placementMode && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
              {TYPE_FILTERS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === t
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1 border border-slate-200 rounded-lg bg-white p-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.2).toFixed(1))))}
              aria-label="Zoom out campus map"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono tabular-nums text-slate-600 px-1">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.2).toFixed(1))))}
              aria-label="Zoom in campus map"
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="relative overflow-auto bg-slate-100/80 max-h-[420px]">
        <div
          className="relative transition-transform duration-150 origin-top-left"
          style={{
            width: `${zoom * 100}%`,
            minWidth: '640px',
            aspectRatio: '16 / 9',
          }}
        >
          <svg
            viewBox="0 0 1000 562"
            className={`w-full h-full block select-none ${
              placementMode ? 'cursor-crosshair' : 'cursor-default'
            }`}
            onClick={handleSvgClick}
          >
            {/* Campus grounds background */}
            <rect width="1000" height="562" fill="#F1F5F9" />

            {/* Subtle grid lines */}
            <defs>
              <pattern
                id="campusGrid"
                width="40"
                height="40"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="1000" height="562" fill="url(#campusGrid)" />

            {/* Central green quad */}
            <rect
              x="290"
              y="225"
              width="340"
              height="155"
              rx="18"
              fill="#DCFCE7"
              stroke="#BBF7D0"
              strokeWidth="2"
            />
            <text
              x="460"
              y="305"
              textAnchor="middle"
              fill="#15803D"
              fontSize="13"
              fontWeight="600"
            >
              Central Campus Quad
            </text>

            {/* Campus Walkways */}
            <path
              d="M 140 205 L 860 205 M 275 90 L 275 495 M 645 90 L 645 495 M 140 395 L 860 395"
              stroke="#CBD5E1"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
            />

            {/* Academic Block A */}
            <g>
              <rect
                x="85"
                y="95"
                width="175"
                height="115"
                rx="10"
                fill="#FFFFFF"
                stroke="#94A3B8"
                strokeWidth="2"
              />
              <text x="172" y="150" textAnchor="middle" fill="#1E293B" fontSize="13" fontWeight="700">
                Academic Block A
              </text>
              <text x="172" y="168" textAnchor="middle" fill="#64748B" fontSize="11">
                Classrooms & Lecture Halls
              </text>
            </g>

            {/* Science & Engineering Wing */}
            <g>
              <rect
                x="335"
                y="65"
                width="245"
                height="115"
                rx="10"
                fill="#FFFFFF"
                stroke="#94A3B8"
                strokeWidth="2"
              />
              <text x="457" y="120" textAnchor="middle" fill="#1E293B" fontSize="13" fontWeight="700">
                Science & Engineering Wing
              </text>
              <text x="457" y="138" textAnchor="middle" fill="#64748B" fontSize="11">
                Labs, Robotics & IT
              </text>
            </g>

            {/* Central Library */}
            <g>
              <rect
                x="680"
                y="95"
                width="200"
                height="115"
                rx="10"
                fill="#FFFFFF"
                stroke="#94A3B8"
                strokeWidth="2"
              />
              <text x="780" y="150" textAnchor="middle" fill="#1E293B" fontSize="13" fontWeight="700">
                Central Library
              </text>
              <text x="780" y="168" textAnchor="middle" fill="#64748B" fontSize="11">
                Study Halls & Terminals
              </text>
            </g>

            {/* Student Union & Canteen */}
            <g>
              <rect
                x="685"
                y="265"
                width="195"
                height="115"
                rx="10"
                fill="#FFFFFF"
                stroke="#94A3B8"
                strokeWidth="2"
              />
              <text x="782" y="320" textAnchor="middle" fill="#1E293B" fontSize="13" fontWeight="700">
                Student Union & Canteen
              </text>
              <text x="782" y="338" textAnchor="middle" fill="#64748B" fontSize="11">
                Dining & Common Areas
              </text>
            </g>

            {/* North Hostel */}
            <g>
              <rect
                x="110"
                y="340"
                width="195"
                height="135"
                rx="10"
                fill="#FFFFFF"
                stroke="#94A3B8"
                strokeWidth="2"
              />
              <text x="207" y="405" textAnchor="middle" fill="#1E293B" fontSize="13" fontWeight="700">
                North Hostel
              </text>
              <text x="207" y="423" textAnchor="middle" fill="#64748B" fontSize="11">
                Residential & Washrooms
              </text>
            </g>

            {/* Administration Block */}
            <g>
              <rect
                x="415"
                y="385"
                width="205"
                height="105"
                rx="10"
                fill="#FFFFFF"
                stroke="#94A3B8"
                strokeWidth="2"
              />
              <text x="517" y="435" textAnchor="middle" fill="#1E293B" fontSize="13" fontWeight="700">
                Administration Block
              </text>
              <text x="517" y="453" textAnchor="middle" fill="#64748B" fontSize="11">
                Proctor Cell & Helpdesk
              </text>
            </g>

            {/* Placement marker for admin */}
            {placementMode && placedCoords && (
              <g
                transform={`translate(${placedCoords.mapX * 10}, ${
                  placedCoords.mapY * 5.62
                })`}
              >
                <circle r="14" fill="#1D4ED8" fillOpacity="0.2" />
                <circle r="7" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2.5" />
              </g>
            )}
          </svg>

          {/* Interactive HTML Pins layered over the SVG */}
          {filtered.map((loc) => {
            const isSelected = loc.id === selectedLocationId;
            const isHovered = loc.id === hoveredId;
            const issues = loc.activeIssueCount || 0;

            return (
              <button
                key={loc.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectLocation?.(loc);
                }}
                onMouseEnter={() => setHoveredId(loc.id)}
                onMouseLeave={() => setHoveredId(null)}
                style={{
                  left: `${loc.mapX}%`,
                  top: `${loc.mapY}%`,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 group flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium shadow-sm transition-transform duration-150 ${
                  isSelected
                    ? 'bg-blue-700 text-white border-blue-800 scale-105 z-20'
                    : issues > 0
                    ? 'bg-white text-slate-900 border-amber-400 hover:border-blue-600 z-10'
                    : 'bg-white text-slate-800 border-slate-300 hover:border-blue-600 z-10'
                }`}
              >
                <MapPin
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isSelected
                      ? 'text-white'
                      : issues > 0
                      ? 'text-amber-600'
                      : 'text-blue-700'
                  }`}
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">{loc.roomCode}</span>
                {issues > 0 && (
                  <span
                    className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded ${
                      isSelected
                        ? 'bg-blue-800 text-white'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {issues}
                  </span>
                )}

                {isHovered && (
                  <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-56 p-2.5 rounded-lg bg-slate-900 text-white text-left shadow-lg z-30">
                    <div className="font-semibold text-xs truncate">{loc.name}</div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {loc.buildingName} · {loc.floor}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {issues} active {issues === 1 ? 'issue' : 'issues'} · Type: {loc.type}
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white border-t border-slate-200 text-xs text-slate-500">
        <span>
          Click any marker to select Building, Floor, and Room automatically.
        </span>
        <span className="font-mono tabular-nums">
          {filtered.length} campus markers shown
        </span>
      </div>
    </div>
  );
}
