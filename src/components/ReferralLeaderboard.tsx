import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  Trophy,
  Medal,
  Award,
  Users,
  Sparkles,
  RefreshCw,
  MapPin,
  ArrowRight,
  Share2,
  MessageCircle,
  Copy,
  Check,
  ExternalLink,
  Code2,
  Eye,
  Search,
  X,
  Link2,
  Tag,
  Truck,
  Zap,
  TrendingUp,
  Globe,
  History,
  Calendar,
  Activity,
  Download,
} from 'lucide-react';

export interface LeaderboardEntry {
  rank: number;
  applicationId?: string;
  displayName: string;
  district: string;
  state: string;
  tier: string;
  referralsCount: number;
  referralBonusPoints: number;
  totalPoints: number;
  referralCode: string;
  districtRank?: number;
}

export interface DistrictOfferItem {
  id: string;
  name: string;
  size: string;
  brandSeries: string;
  panelType: string;
  originalPrice: number;
  price: number;
  discount: string;
  discountPercent: number;
  subsidyPercent: number;
  defaultMonths: number;
  monthlySubsidy: number;
  totalSubsidy: number;
  exchangeBonus: number;
  cashback: number;
  localOffer: string;
  eta: string;
  stockCount: number;
  imageUrl: string;
}

interface DistrictOffersPayload {
  district: string;
  state: string;
  hubBadge: string;
  deliveryEta: string;
  hubLocalPerk: string;
  extraDiscountPercent: number;
  availableDistricts: string[];
  offers: DistrictOfferItem[];
}

interface ReferralLeaderboardProps {
  currentReferralCode?: string;
  userDistrict?: string;
  userState?: string;
  refreshTrigger?: number;
  onNavigateApply?: () => void;
  onApplyDistrictOffer?: (offer: DistrictOfferItem & { district: string; state: string }) => void;
}

interface OpenGraphSnapshot {
  title: string;
  description: string;
  url: string;
  image: string;
  imageAlt: string;
  siteName: string;
}

export interface DayPointTrend {
  dayIndex: number;
  dayLabel: string;
  dateStr: string;
  points: number;
  dailyDelta: number;
}

export interface RankHistoryPoint {
  dayIndex: number;
  dayLabel: string;
  dateStr: string;
  rank: number;
  points: number;
  deltaRank: number; // positive = positions gained
  event: string;
}

const TIER_BADGE_STYLES: Record<string, string> = {
  Bronze: 'bg-amber-700 text-amber-50 border border-amber-400/60',
  Silver: 'bg-slate-200 text-slate-900 border border-slate-300',
  Gold: 'bg-amber-300 text-amber-950 border border-yellow-200',
  Platinum: 'bg-cyan-200 text-[var(--sainex-ink)] border border-cyan-400',
};

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function upsertHeadMeta(attrName: 'property' | 'name', attrValue: string, content: string) {
  if (typeof document === 'undefined') return;
  let tag = document.head.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attrName, attrValue);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertHeadLink(rel: string, href: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', rel);
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertLeaderboardJsonLd(snapshot: OpenGraphSnapshot, topEntries: LeaderboardEntry[]) {
  if (typeof document === 'undefined') return;
  const scriptId = 'sainex-leaderboard-jsonld';
  let script = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: snapshot.title,
    description: snapshot.description,
    url: snapshot.url,
    numberOfItems: topEntries.length,
    itemListElement: topEntries.slice(0, 5).map(entry => ({
      '@type': 'ListItem',
      position: entry.rank,
      name: `${entry.displayName} (${entry.tier} Tier — ${entry.totalPoints} pts)`,
    })),
  });
}

// Deterministically compute 7-day cumulative points trend ending exactly at entry.totalPoints
export function compute7DayPointsTrend(entry: LeaderboardEntry): {
  values: number[];
  details: DayPointTrend[];
  totalGain7d: number;
} {
  const total = entry.totalPoints;
  const hash = (entry.referralCode || entry.displayName || 'ref')
    .split('')
    .reduce((a, b) => a + b.charCodeAt(0), 0);

  const startRatio = Math.max(0.48, Math.min(0.82, 0.62 + ((hash % 16) - 8) / 100));
  const start = Math.max(250, Math.round(total * startRatio));
  const netGain = Math.max(0, total - start);

  const weights = [
    1 + (hash % 3),
    hash % 2,
    2 + ((hash >> 1) % 4),
    1 + ((hash >> 2) % 3),
    2 + ((hash >> 3) % 4),
    3 + ((hash >> 4) % 3),
  ];
  const sumW = weights.reduce((a, b) => a + b, 0) || 1;

  const pointsSeries: number[] = [start];
  let cur = start;
  for (let i = 0; i < 5; i++) {
    const step = Math.round((netGain * weights[i]) / sumW);
    cur += step;
    pointsSeries.push(cur);
  }
  pointsSeries.push(total);

  const today = new Date();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const details: DayPointTrend[] = pointsSeries.map((pts, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - idx));
    const dayLabel =
      idx === 6
        ? 'Today'
        : idx === 5
        ? 'Yesterday'
        : `${dayNames[d.getDay()]} (${d.getDate()} ${d.toLocaleString('default', { month: 'short' })})`;
    const prev = idx === 0 ? Math.round(pts * 0.95) : pointsSeries[idx - 1];
    return {
      dayIndex: idx,
      dayLabel,
      dateStr: d.toLocaleDateString('en-GB'),
      points: pts,
      dailyDelta: Math.max(0, pts - prev),
    };
  });

  return {
    values: pointsSeries,
    details,
    totalGain7d: netGain,
  };
}

// Mini D3.js Sparkline Chart Component inside each table row and card
export function D3Sparkline({
  data,
  width = 96,
  height = 28,
  color = '#0757D5',
  gradientId = 'spark-grad',
  showEndDot = true,
}: {
  data: number[];
  width?: number;
  height?: number;
  color?: string;
  gradientId?: string;
  showEndDot?: boolean;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (!data || data.length < 2) return null;

  const px = 3;
  const py = 3;
  const minVal = d3.min(data) ?? 0;
  const maxVal = d3.max(data) ?? 100;
  const valRange = maxVal - minVal || 1;

  const xScale = d3
    .scaleLinear()
    .domain([0, data.length - 1])
    .range([px, width - px]);

  const yScale = d3
    .scaleLinear()
    .domain([minVal - valRange * 0.08, maxVal + valRange * 0.08])
    .range([height - py, py]);

  const lineGen = d3
    .line<number>()
    .x((_, i) => xScale(i))
    .y(d => yScale(d))
    .curve(d3.curveMonotoneX);

  const areaGen = d3
    .area<number>()
    .x((_, i) => xScale(i))
    .y0(height)
    .y1(d => yScale(d))
    .curve(d3.curveMonotoneX);

  const pathLine = lineGen(data) || '';
  const pathArea = areaGen(data) || '';

  const lastIdx = data.length - 1;
  const endX = xScale(lastIdx);
  const endY = yScale(data[lastIdx]);

  return (
    <div className="relative inline-flex items-center">
      <svg
        width={width}
        height={height}
        className="overflow-visible select-none"
        onMouseLeave={() => setActiveIdx(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={pathArea} fill={`url(#${gradientId})`} />
        <path
          d={pathLine}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {showEndDot && (
          <circle
            cx={endX}
            cy={endY}
            r="3"
            fill={color}
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        )}
        {activeIdx !== null && (
          <circle
            cx={xScale(activeIdx)}
            cy={yScale(data[activeIdx])}
            r="3.5"
            fill="var(--sainex-ink)"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        )}
        {data.map((_, i) => (
          <rect
            key={i}
            x={xScale(i) - width / data.length / 2}
            y={0}
            width={width / data.length}
            height={height}
            fill="transparent"
            className="cursor-pointer"
            onMouseEnter={() => setActiveIdx(i)}
          />
        ))}
      </svg>
      {activeIdx !== null && (
        <div
          className="absolute z-30 pointer-events-none -top-6 transform -translate-x-1/2 bg-[var(--sainex-ink)] text-white text-[9px] font-black px-1.5 py-0.5 rounded shadow whitespace-nowrap"
          style={{ left: xScale(activeIdx) }}
        >
          {data[activeIdx].toLocaleString()} pts (D{activeIdx + 1})
        </div>
      )}
    </div>
  );
}

// Compute deterministic 7-day rank progression for modal
export function compute7DayRankHistory(entry: LeaderboardEntry): {
  history: RankHistoryPoint[];
  currentRank: number;
  peakRank: number;
  netRankChange: number;
  pointsGained7d: number;
} {
  const currentRank = entry.rank;
  const hash = (entry.referralCode || entry.displayName || 'ref')
    .split('')
    .reduce((a, b) => a + b.charCodeAt(0), 0);

  const ranksGained = currentRank === 1 ? Math.min(3, 1 + (hash % 3)) : Math.min(5, 1 + (hash % 4));
  const startingRank = currentRank + ranksGained;

  const today = new Date();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const history: RankHistoryPoint[] = [];

  const stepDays = [1, 3, 5];
  let r = startingRank;
  let remainingSteps = ranksGained;

  const pointsTrend = compute7DayPointsTrend(entry);

  const sampleEvents = [
    'Joined Referral Community (+250 Welcome Pts)',
    '1st Friend Referral Approved (+500 Pts)',
    'Subsidy Verification Desk Approved (+250 Pts)',
    '2nd Friend Referral Approved (+500 Pts)',
    'Exclusive Monthly Milestone Perk Unlocked',
    '3rd Friend Referral Approved (+500 Pts)',
    `Current Rank #${currentRank} Achieved`,
  ];

  for (let idx = 0; idx < 7; idx++) {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - idx));
    const dayLabel =
      idx === 6
        ? 'Today'
        : idx === 5
        ? 'Yesterday'
        : `${dayNames[d.getDay()]} (${d.getDate()} ${d.toLocaleString('default', { month: 'short' })})`;

    if (idx === 6) {
      r = currentRank;
    } else if (stepDays.includes(idx) && remainingSteps > 0) {
      const drop = Math.min(remainingSteps, Math.max(1, Math.round(remainingSteps / 2)));
      r = Math.max(currentRank, r - drop);
      remainingSteps -= drop;
    }

    const prevRank = idx === 0 ? startingRank : history[idx - 1].rank;
    const deltaRank = prevRank - r;

    history.push({
      dayIndex: idx,
      dayLabel,
      dateStr: d.toLocaleDateString('en-GB'),
      rank: r,
      points: pointsTrend.values[idx] || entry.totalPoints,
      deltaRank,
      event: sampleEvents[idx] || 'Referral Points Activity',
    });
  }

  const allRanks = history.map(h => h.rank);
  const peakRank = Math.min(...allRanks);
  const netRankChange = startingRank - currentRank;

  return {
    history,
    currentRank,
    peakRank,
    netRankChange,
    pointsGained7d: pointsTrend.totalGain7d,
  };
}

// Interactive D3 Rank History SVG Chart for Modal
function D3RankHistoryChart({
  history,
  width = 500,
  height = 160,
}: {
  history: RankHistoryPoint[];
  width?: number;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!history || history.length < 2) return null;

  const px = 32;
  const py = 22;
  const ranks = history.map(h => h.rank);
  const minRank = Math.min(...ranks); // best rank e.g. 1
  const maxRank = Math.max(...ranks); // lowest rank e.g. 6

  // Inverted rank scale: lower number (rank 1) should be at top (py)
  const yScale = d3
    .scaleLinear()
    .domain([maxRank + 0.8, Math.max(1, minRank - 0.5)])
    .range([height - py, py]);

  const xScale = d3
    .scaleLinear()
    .domain([0, history.length - 1])
    .range([px, width - px]);

  const lineGen = d3
    .line<RankHistoryPoint>()
    .x((_, i) => xScale(i))
    .y(d => yScale(d.rank))
    .curve(d3.curveMonotoneX);

  const areaGen = d3
    .area<RankHistoryPoint>()
    .x((_, i) => xScale(i))
    .y0(height - py)
    .y1(d => yScale(d.rank))
    .curve(d3.curveMonotoneX);

  const lineD = lineGen(history) || '';
  const areaD = areaGen(history) || '';

  const guideRanks = Array.from(new Set([minRank, Math.round((minRank + maxRank) / 2), maxRank])).sort(
    (a, b) => a - b
  );

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none bg-slate-50/80 rounded-2xl border border-slate-200 p-1"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="modal-rank-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--sainex-primary)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--sainex-primary)" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Horizontal guide lines */}
        {guideRanks.map(r => (
          <g key={r}>
            <line
              x1={px}
              x2={width - px}
              y1={yScale(r)}
              y2={yScale(r)}
              stroke="#E2E8F0"
              strokeDasharray="4 4"
            />
            <text
              x={px - 8}
              y={yScale(r) + 3.5}
              textAnchor="end"
              fontSize="10"
              fontWeight="bold"
              fill="#94A3B8"
            >
              #{r}
            </text>
          </g>
        ))}

        <path d={areaD} fill="url(#modal-rank-grad)" />
        <path
          d={lineD}
          fill="none"
          stroke="var(--sainex-primary)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {history.map((h, i) => {
          const isLatest = i === history.length - 1;
          return (
            <g key={i}>
              <circle
                cx={xScale(i)}
                cy={yScale(h.rank)}
                r={isLatest ? 5.5 : 4}
                fill={isLatest ? '#F59E0B' : '#0757D5'}
                stroke="#ffffff"
                strokeWidth="2"
                className="transition-transform hover:scale-125"
              />
              <text
                x={xScale(i)}
                y={height - 6}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={isLatest ? '#0757D5' : '#64748B'}
              >
                {h.dayLabel.includes('Today') ? 'Today' : h.dayLabel.slice(0, 3)}
              </text>
              <rect
                x={xScale(i) - width / history.length / 2}
                y={0}
                width={width / history.length}
                height={height}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
              />
            </g>
          );
        })}

        {hoverIdx !== null && (
          <g>
            <circle
              cx={xScale(hoverIdx)}
              cy={yScale(history[hoverIdx].rank)}
              r="6.5"
              fill="var(--sainex-ink)"
              stroke="#ffffff"
              strokeWidth="2"
            />
          </g>
        )}
      </svg>

      {hoverIdx !== null && (
        <div
          className="absolute -top-11 z-30 pointer-events-none transform -translate-x-1/2 bg-[var(--sainex-ink)] text-white text-xs font-bold px-3 py-1.5 rounded-xl shadow-lg border border-blue-400/30 whitespace-nowrap space-x-2"
          style={{ left: `${(xScale(hoverIdx) / width) * 100}%` }}
        >
          <span className="text-amber-300 font-black">Rank #{history[hoverIdx].rank}</span>
          <span className="text-slate-300">•</span>
          <span>{history[hoverIdx].points.toLocaleString()} pts</span>
          <span className="text-slate-400 text-[10px]">({history[hoverIdx].dayLabel})</span>
        </div>
      )}
    </div>
  );
}

export default function ReferralLeaderboard({
  currentReferralCode,
  userDistrict,
  userState,
  refreshTrigger = 0,
  onNavigateApply,
  onApplyDistrictOffer,
}: ReferralLeaderboardProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [totalParticipants, setTotalParticipants] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [activeSharePlatform, setActiveSharePlatform] = useState<string>('');
  const [showPreviewPanel, setShowPreviewPanel] = useState(true);
  const [showOgMetaInspector, setShowOgMetaInspector] = useState(false);
  const [lastOgSyncTime, setLastOgSyncTime] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedRankLink, setCopiedRankLink] = useState(false);
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [districtOffers, setDistrictOffers] = useState<DistrictOffersPayload | null>(null);
  const [districtLoading, setDistrictLoading] = useState(false);
  const [nativeShareStatus, setNativeShareStatus] = useState<'' | 'shared' | 'fallback'>('');

  // Dropdown filter: Global vs My District
  const [leaderboardScope, setLeaderboardScope] = useState<'global' | 'district'>('global');

  // Modal: View 7-Day Rank History
  const [rankHistoryModalOpen, setRankHistoryModalOpen] = useState(false);
  const [historyTargetCode, setHistoryTargetCode] = useState<string>('');
  const [exportedCsv, setExportedCsv] = useState(false);

  const fetchLeaderboard = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/loyalty/leaderboard');
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not load referral leaderboard.');
        return;
      }
      setEntries(Array.isArray(data.leaderboard) ? data.leaderboard : []);
      setTotalParticipants(Number(data.totalParticipants) || 0);
    } catch {
      setErrorMsg('Unable to connect to leaderboard service.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeaderboard();
  }, [refreshTrigger]);

  useEffect(() => {
    if (userDistrict && userDistrict.trim()) {
      setSelectedDistrict('');
    }
  }, [userDistrict]);

  const currentEntry = currentReferralCode
    ? entries.find(e => e.referralCode === currentReferralCode)
    : undefined;

  const registeredDistrict = (userDistrict || currentEntry?.district || 'Pune').trim();
  const activeOfferDistrict = (selectedDistrict || registeredDistrict || 'Pune').trim();
  const activeOfferState = (userState || currentEntry?.state || '').trim();

  // Scoped entries based on Global vs My District toggle
  const scopedEntries = useMemo(() => {
    if (leaderboardScope === 'district') {
      const match = registeredDistrict.toLowerCase();
      const filtered = entries.filter(e => e.district.toLowerCase() === match);
      return filtered.map((e, idx) => ({
        ...e,
        districtRank: idx + 1,
      }));
    }
    return entries;
  }, [entries, leaderboardScope, registeredDistrict]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scopedEntries;
    return scopedEntries.filter(entry => {
      const nameMatch = entry.displayName.toLowerCase().includes(q);
      const appIdMatch = (entry.applicationId || '').toLowerCase().includes(q);
      const refCodeMatch = (entry.referralCode || '').toLowerCase().includes(q);
      const rankMatch = `#${entry.rank}`.includes(q) || String(entry.rank) === q;
      const districtMatch = entry.district.toLowerCase().includes(q);
      return nameMatch || appIdMatch || refCodeMatch || rankMatch || districtMatch;
    });
  }, [scopedEntries, searchQuery]);

  const topThree = scopedEntries.slice(0, 3);

  // Active entry for Rank History Modal
  const activeHistoryEntry = useMemo(() => {
    if (historyTargetCode) {
      const found = entries.find(e => e.referralCode === historyTargetCode);
      if (found) return found;
    }
    return currentEntry || entries[0] || null;
  }, [currentEntry, entries, historyTargetCode]);

  const rankHistoryData = useMemo(() => {
    if (!activeHistoryEntry) return null;
    return compute7DayRankHistory(activeHistoryEntry);
  }, [activeHistoryEntry]);

  useEffect(() => {
    let cancelled = false;
    setDistrictLoading(true);
    const params = new URLSearchParams({ district: activeOfferDistrict });
    if (activeOfferState && !selectedDistrict) {
      params.set('state', activeOfferState);
    }
    fetch(`/api/loyalty/district-offers?${params.toString()}`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!cancelled && data && Array.isArray(data.offers)) {
          setDistrictOffers(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDistrictLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeOfferDistrict, activeOfferState, selectedDistrict, refreshTrigger]);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const shareUrl = currentReferralCode
    ? `${originUrl}/?ref=${encodeURIComponent(currentReferralCode)}`
    : typeof window !== 'undefined'
    ? window.location.origin + window.location.pathname
    : '/';

  const topRankingLine = topThree
    .map(e => `#${e.rank} ${e.displayName} (${e.totalPoints.toLocaleString()} pts • ${e.tier})`)
    .join(' | ');

  const shareMessage = currentEntry
    ? `🏆 I'm Rank #${currentEntry.rank} (${currentEntry.tier} Badge, ${currentEntry.totalPoints.toLocaleString()} pts) on the Sainex LED TV Referral Leaderboard! Current Rankings: ${topRankingLine}. Claim 50%–80% monthly subsidy + 250 Welcome Points: ${shareUrl}`
    : entries.length > 0
    ? `🏆 Live Sainex LED TV Referral Leaderboard Rankings: ${topRankingLine}. Join & earn +500 Bonus Loyalty Points per referral: ${shareUrl}`
    : `🏆 Join the Sainex LED TV Referral Leaderboard & earn +500 Bonus Loyalty Points per friend on 50%–80% monthly subsidy LED TVs! Apply here: ${shareUrl}`;

  const ogSnapshot: OpenGraphSnapshot = useMemo(() => {
    const title = currentEntry
      ? `Rank #${currentEntry.rank} (${currentEntry.tier} Badge) — ${currentEntry.displayName} | Sainex Leaderboard`
      : entries.length > 0
      ? `Sainex Referral Leaderboard — Top #1 ${entries[0].displayName} (${entries[0].totalPoints.toLocaleString()} pts)`
      : 'Sainex LED TV Referral Leaderboard — Earn +500 Bonus Points';

    const description = currentEntry
      ? `${currentEntry.displayName} is ranked #${currentEntry.rank} with ${currentEntry.totalPoints.toLocaleString()} Loyalty Points & ${currentEntry.referralsCount} referral${currentEntry.referralsCount === 1 ? '' : 's'}. Claim 50%–80% monthly subsidy + 250 Welcome Points.`
      : entries.length > 0
      ? `Live standings across ${totalParticipants || entries.length} Sainex subsidy members: ${topRankingLine}. Join today for 250 Welcome Points.`
      : 'Explore 108+ Sainex LED TVs with 50%–80% monthly subsidy plans and earn +500 Bonus Loyalty Points per referral.';

    const imagePath = currentReferralCode
      ? `/api/loyalty/og-card.svg?ref=${encodeURIComponent(currentReferralCode)}`
      : '/api/loyalty/og-card.svg';

    const imageAlt = currentEntry
      ? `Sainex Referral Leaderboard Snapshot for ${currentEntry.displayName} — Rank #${currentEntry.rank}, ${currentEntry.tier} Tier`
      : 'Sainex LED TV Referral Leaderboard Live Standings Snapshot';

    return {
      title,
      description,
      url: shareUrl,
      image: `${originUrl}${imagePath}`,
      imageAlt,
      siteName: 'Sainex LED TV Manufacturing Point',
    };
  }, [currentEntry, currentReferralCode, entries, originUrl, shareUrl, topRankingLine, totalParticipants]);

  const syncOpenGraphHeadTags = useCallback(
    (platformLabel?: string) => {
      upsertHeadMeta('property', 'og:type', 'website');
      upsertHeadMeta('property', 'og:site_name', ogSnapshot.siteName);
      upsertHeadMeta('property', 'og:title', ogSnapshot.title);
      upsertHeadMeta('property', 'og:description', ogSnapshot.description);
      upsertHeadMeta('property', 'og:url', ogSnapshot.url);
      upsertHeadMeta('property', 'og:image', ogSnapshot.image);
      upsertHeadMeta('property', 'og:image:alt', ogSnapshot.imageAlt);
      upsertHeadMeta('name', 'twitter:card', 'summary_large_image');
      upsertHeadMeta('name', 'twitter:title', ogSnapshot.title);
      upsertHeadMeta('name', 'twitter:description', ogSnapshot.description);
      upsertHeadMeta('name', 'twitter:image', ogSnapshot.image);
      upsertHeadLink('canonical', ogSnapshot.url);
      upsertLeaderboardJsonLd(ogSnapshot, entries);

      setLastOgSyncTime(
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
      if (platformLabel) {
        setActiveSharePlatform(platformLabel);
        setShowPreviewPanel(true);
      }
    },
    [entries, ogSnapshot]
  );

  useEffect(() => {
    syncOpenGraphHeadTags();
  }, [syncOpenGraphHeadTags]);

  const myRankStatusUrl = currentEntry
    ? `${originUrl}/?ref=${encodeURIComponent(currentEntry.referralCode)}&rank=${currentEntry.rank}`
    : shareUrl;

  const handleCopyMyRank = async () => {
    syncOpenGraphHeadTags('Copy My Rank');
    await copyTextSafe(myRankStatusUrl);
    setCopiedRankLink(true);
    setTimeout(() => setCopiedRankLink(false), 2200);
  };

  const handleNativeShare = async () => {
    syncOpenGraphHeadTags('Web Share');
    const shareTitle = currentEntry
      ? `Rank #${currentEntry.rank} (${currentEntry.tier} Badge) — ${currentEntry.totalPoints.toLocaleString()} Loyalty Points`
      : 'Sainex LED TV Referral Leaderboard';
    const shareText = currentEntry
      ? `I'm Rank #${currentEntry.rank} (${currentEntry.tier} Badge) with ${currentEntry.totalPoints.toLocaleString()} Loyalty Points & ${currentEntry.referralsCount} referrals on the Sainex LED TV Referral Leaderboard! Join & claim 50%–80% monthly subsidy:`
      : shareMessage;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: myRankStatusUrl,
        });
        setNativeShareStatus('shared');
        setTimeout(() => setNativeShareStatus(''), 2500);
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
      }
    }

    await copyTextSafe(`${shareText} ${myRankStatusUrl}`);
    setShareOpen(true);
    setNativeShareStatus('fallback');
    setTimeout(() => setNativeShareStatus(''), 2500);
  };

  const handleExportLeaderboardCsv = () => {
    if (filteredEntries.length === 0) return;

    const escapeCsv = (val: unknown) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
      leaderboardScope === 'district' ? 'District Rank' : 'Rank',
      'Global Rank',
      'Member',
      'Application ID',
      'District',
      'State',
      'Tier Badge',
      'Friends Referred',
      'Referral Bonus Points',
      'Total Loyalty Points',
      'Referral Code',
    ];

    const rows = filteredEntries.map(entry => [
      leaderboardScope === 'district' && entry.districtRank ? entry.districtRank : entry.rank,
      entry.rank,
      entry.displayName,
      entry.applicationId || '',
      entry.district,
      entry.state || '',
      entry.tier,
      entry.referralsCount,
      entry.referralBonusPoints,
      entry.totalPoints,
      entry.referralCode,
    ]);

    const csvContent =
      '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows.map(r => r.map(escapeCsv).join(','))].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const scopeSlug = leaderboardScope === 'district' ? registeredDistrict.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'global';
    link.href = url;
    link.download = `sainex-referral-leaderboard-${scopeSlug}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportedCsv(true);
    setTimeout(() => setExportedCsv(false), 2200);
  };

  const whatsappShareHref = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`;
  const facebookShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(shareMessage)}`;
  const twitterShareHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareMessage)}&url=${encodeURIComponent(shareUrl)}`;

  const previewHost = originUrl.replace(/^https?:\/\//, '') || 'sainex-led-tv.app';

  const renderSocialPreviewCard = (compact = false) => (
    <div className="rounded-2xl border border-blue-200 bg-white overflow-hidden shadow-md">
      {/* 1.91:1 Open Graph Snapshot Banner */}
      <div
        className={`relative bg-gradient-to-br from-[var(--sainex-ink)] via-[var(--sainex-soft)] to-[var(--sainex-primary)] text-white ${
          compact ? 'p-4' : 'p-5 sm:p-6'
        } overflow-hidden`}
      >
        <div className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-cyan-400/15 blur-xl pointer-events-none" />
        <div className="relative z-10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center space-x-1.5 bg-amber-400 text-[var(--sainex-ink)] text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider">
              <Trophy className="w-3 h-3" />
              <span>Sainex Leaderboard Card</span>
            </span>
            <span className="text-[10px] font-bold text-cyan-200 bg-white/10 border border-white/15 px-2.5 py-0.5 rounded-full">
              {currentEntry
                ? `Rank #${currentEntry.rank} • ${currentEntry.tier} Tier`
                : `${totalParticipants || entries.length} Active Members`}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h4 className={`${compact ? 'text-base' : 'text-lg sm:text-xl'} font-black leading-tight`}>
                {currentEntry
                  ? `${currentEntry.displayName} — Rank #${currentEntry.rank}`
                  : entries.length > 0
                  ? `Top Leader: ${entries[0].displayName} (#1)`
                  : 'Sainex Official Referral Leaderboard'}
              </h4>
              <p className="text-xs text-blue-100 mt-1">
                {currentEntry
                  ? `${currentEntry.totalPoints.toLocaleString()} Loyalty Points • ${currentEntry.referralsCount} Referrals • ${currentEntry.district}`
                  : 'Earn +500 Bonus Points per referral on 50%–80% Monthly Subsidy LED TVs'}
              </p>
            </div>
            {currentEntry && (
              <div className="bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-right shrink-0">
                <span className="text-[10px] uppercase tracking-wider text-cyan-200 font-bold block">
                  Total Score
                </span>
                <span className="text-base font-black text-amber-300">
                  {currentEntry.totalPoints.toLocaleString()} pts
                </span>
              </div>
            )}
          </div>

          {topThree.length > 0 && !compact && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
              {topThree.map(entry => (
                <div
                  key={`og-snap-${entry.rank}-${entry.referralCode}`}
                  className="bg-white/10 border border-white/15 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center space-x-2 min-w-0">
                    <span className="font-black text-amber-300">#{entry.rank}</span>
                    <span className="font-bold truncate">{entry.displayName}</span>
                  </div>
                  <span className="font-black text-cyan-200 shrink-0 ml-2">
                    {entry.totalPoints.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Social Platform Link Card Footer */}
      <div className={`${compact ? 'p-3' : 'p-4'} bg-slate-50 border-t border-slate-200 space-y-2`}>
        <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
          <span className="truncate">{previewHost}</span>
          <span className="inline-flex items-center space-x-1 text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
            <Check className="w-3 h-3" />
            <span>
              {activeSharePlatform
                ? `OG Synced (${activeSharePlatform})`
                : lastOgSyncTime
                ? `OG Tags Live (${lastOgSyncTime})`
                : 'OG Tags Live'}
            </span>
          </span>
        </div>
        <p className="text-xs sm:text-sm font-black text-[var(--sainex-ink)] leading-snug line-clamp-2">
          {ogSnapshot.title}
        </p>
        <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
          {ogSnapshot.description}
        </p>

        {!compact && (
          <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowOgMetaInspector(prev => !prev)}
              className="inline-flex items-center space-x-1.5 text-[11px] font-bold text-[var(--sainex-primary)] hover:text-blue-800 transition"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{showOgMetaInspector ? 'Hide Open Graph Meta Tags' : 'Inspect Open Graph Meta Tags'}</span>
            </button>
            <a
              href={ogSnapshot.image}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center space-x-1 text-[11px] font-bold text-slate-600 hover:text-[var(--sainex-ink)] transition"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Open OG Card Image</span>
            </a>
          </div>
        )}

        {!compact && showOgMetaInspector && (
          <div className="mt-2 bg-[var(--sainex-ink)] text-blue-100 rounded-xl p-3 text-[11px] font-mono space-y-1 overflow-x-auto">
            <div>
              <span className="text-amber-300">og:title</span> = &quot;{ogSnapshot.title}&quot;
            </div>
            <div>
              <span className="text-amber-300">og:description</span> = &quot;{ogSnapshot.description}&quot;
            </div>
            <div>
              <span className="text-amber-300">og:url</span> = &quot;{ogSnapshot.url}&quot;
            </div>
            <div>
              <span className="text-amber-300">og:image</span> = &quot;{ogSnapshot.image}&quot;
            </div>
            <div>
              <span className="text-cyan-300">twitter:card</span> = &quot;summary_large_image&quot;
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-xl border border-blue-100 space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-100 pb-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-amber-100 text-amber-900 text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider inline-flex items-center space-x-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-600" />
              <span>Community Leaderboard</span>
            </span>
            {leaderboardScope === 'district' && (
              <span className="bg-blue-100 text-[var(--sainex-primary)] text-xs font-black px-3 py-1 rounded-full inline-flex items-center space-x-1">
                <MapPin className="w-3.5 h-3.5" />
                <span>District View: {registeredDistrict}</span>
              </span>
            )}
          </div>
          <h2 className="text-2xl font-black text-[var(--sainex-ink)] mt-1">
            Referral Leaderboard — Top Loyalty Point Earners
          </h2>
          <p className="text-sm text-slate-600">
            Ranked by total Sainex Loyalty Points earned across LED TV purchases, subsidy tiers &amp; friend referrals.
          </p>
        </div>

        <div className="relative flex flex-wrap items-center gap-2 shrink-0">
          {totalParticipants > 0 && (
            <span className="text-xs font-bold bg-blue-50 text-[var(--sainex-primary)] border border-blue-200 px-3 py-2 rounded-xl">
              {totalParticipants} Active Member{totalParticipants === 1 ? '' : 's'}
            </span>
          )}

          {/* View My Rank History Button */}
          <button
            type="button"
            onClick={() => {
              setHistoryTargetCode(currentEntry?.referralCode || entries[0]?.referralCode || '');
              setRankHistoryModalOpen(true);
            }}
            title="View 7-day trend of leaderboard rank movements and points"
            className="group inline-flex items-center space-x-1.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-95 duration-200"
          >
            <TrendingUp className="w-3.5 h-3.5 text-amber-300 transition-transform duration-200 group-hover:scale-110" />
            <span>View My Rank History</span>
          </button>

          <a
            href={whatsappShareHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => syncOpenGraphHeadTags('WhatsApp')}
            aria-label="Share Leaderboard Ranking on WhatsApp"
            className="group inline-flex items-center space-x-1.5 bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-sm hover:shadow-md hover:shadow-[#25D366]/35 hover:-translate-y-0.5 hover:scale-105 active:scale-95 transition-all duration-200 ease-out"
          >
            <MessageCircle className="w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-12" />
            <span>WhatsApp</span>
          </a>
          <a
            href={facebookShareHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => syncOpenGraphHeadTags('Facebook')}
            aria-label="Share Leaderboard Ranking on Facebook"
            className="group inline-flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-sm hover:shadow-md hover:shadow-blue-600/35 hover:-translate-y-0.5 hover:scale-105 active:scale-95 transition-all duration-200 ease-out"
          >
            <Share2 className="w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12" />
            <span>Facebook</span>
          </a>
          <button
            type="button"
            onClick={handleCopyMyRank}
            title={
              currentEntry
                ? `Copy your Rank #${currentEntry.rank} leaderboard status link`
                : 'Copy leaderboard status link'
            }
            className="inline-flex items-center space-x-1.5 bg-[var(--sainex-ink)] hover:bg-slate-800 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition shadow-sm hover:-translate-y-0.5 active:scale-95"
          >
            {copiedRankLink ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span>{copiedRankLink ? 'Rank Link Copied!' : 'Copy My Rank'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              syncOpenGraphHeadTags('Share Preview');
              setShareOpen(prev => !prev);
            }}
            className="inline-flex items-center space-x-1.5 bg-[var(--sainex-primary)] hover:bg-blue-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs transition shadow-sm"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={fetchLeaderboard}
            disabled={loading}
            className="inline-flex items-center space-x-1.5 bg-slate-100 hover:bg-blue-50 text-[var(--sainex-ink)] hover:text-[var(--sainex-primary)] font-bold px-3.5 py-2 rounded-xl text-xs transition border border-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {shareOpen && (
            <div className="absolute right-0 top-12 z-20 w-80 sm:w-96 bg-white border border-blue-200 rounded-2xl shadow-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-[var(--sainex-ink)]">
                  Social Share &amp; Open Graph Card
                </span>
                <button
                  type="button"
                  onClick={() => setShareOpen(false)}
                  className="text-xs font-bold text-slate-400 hover:text-slate-700"
                >
                  Close
                </button>
              </div>

              {renderSocialPreviewCard(true)}

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => syncOpenGraphHeadTags('WhatsApp')}
                  className="group bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold px-3 py-2 rounded-xl text-xs flex items-center justify-center space-x-1.5 shadow-sm hover:shadow-md hover:shadow-[#25D366]/35 hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95 transition-all duration-200 ease-out"
                >
                  <MessageCircle className="w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-12" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={facebookShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => syncOpenGraphHeadTags('Facebook')}
                  className="group bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-2 rounded-xl text-xs flex items-center justify-center space-x-1.5 shadow-sm hover:shadow-md hover:shadow-blue-600/35 hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95 transition-all duration-200 ease-out"
                >
                  <Share2 className="w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12" />
                  <span>Facebook</span>
                </a>
                <a
                  href={twitterShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => syncOpenGraphHeadTags('X / Twitter')}
                  className="bg-sky-500 hover:bg-sky-600 text-white font-bold px-3 py-2 rounded-xl text-xs flex items-center justify-center space-x-1.5 transition"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>X / Twitter</span>
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    syncOpenGraphHeadTags('Copy Text');
                    await copyTextSafe(shareMessage);
                    setCopiedShare(true);
                    setTimeout(() => setCopiedShare(false), 2000);
                  }}
                  className="bg-[var(--sainex-ink)] hover:bg-slate-800 text-white font-bold px-3 py-2 rounded-xl text-xs flex items-center justify-center space-x-1.5 transition"
                >
                  {copiedShare ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedShare ? 'Copied!' : 'Copy Text'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {loading && entries.length === 0 ? (
        <div className="py-12 text-center text-sm font-semibold text-slate-500">
          Loading Referral Leaderboard...
        </div>
      ) : entries.length === 0 ? (
        <div className="bg-gradient-to-br from-blue-50 to-slate-50 border border-blue-100 rounded-2xl p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
            <Trophy className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-lg font-black text-[var(--sainex-ink)]">Be the First #1 Referrer on the Board!</h3>
            <p className="text-xs sm:text-sm text-slate-600">
              Submit your LED TV subsidy application and invite friends with your unique referral link to earn +500 Bonus Points per friend and claim the top spot.
            </p>
          </div>
          {onNavigateApply && (
            <button
              type="button"
              onClick={onNavigateApply}
              className="inline-flex items-center space-x-2 bg-[var(--sainex-primary)] hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-xl text-xs sm:text-sm shadow transition"
            >
              <span>Apply &amp; Start Earning Points</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top 3 Podium Cards */}
          {topThree.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {topThree.map(entry => {
                const isYou = Boolean(currentReferralCode && entry.referralCode === currentReferralCode);
                const podiumStyle =
                  entry.rank === 1
                    ? 'from-amber-400 via-yellow-400 to-amber-500 text-[var(--sainex-ink)] border-amber-300 shadow-lg'
                    : entry.rank === 2
                    ? 'from-slate-100 via-slate-200 to-slate-300 text-[var(--sainex-ink)] border-slate-300 shadow-md'
                    : 'from-orange-100 via-amber-100 to-orange-200 text-[var(--sainex-ink)] border-amber-200 shadow-sm';
                const tierCls = TIER_BADGE_STYLES[entry.tier] || TIER_BADGE_STYLES.Bronze;
                const podiumTrend = compute7DayPointsTrend(entry);

                return (
                  <div
                    key={entry.referralCode + '-' + entry.rank}
                    className={`bg-gradient-to-br ${podiumStyle} p-5 rounded-2xl border relative flex flex-col justify-between space-y-3 ${
                      isYou ? 'ring-2 ring-[var(--sainex-primary)]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center space-x-2">
                        <span className="w-8 h-8 rounded-xl bg-white/80 font-black text-sm flex items-center justify-center shadow-xs">
                          {leaderboardScope === 'district' && entry.districtRank
                            ? `#${entry.districtRank}`
                            : `#${entry.rank}`}
                        </span>
                        {entry.rank === 1 ? (
                          <Trophy className="w-5 h-5 text-amber-800" />
                        ) : (
                          <Medal className="w-5 h-5 text-slate-700" />
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isYou && (
                          <span className="bg-[var(--sainex-primary)] text-white text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
                            You
                          </span>
                        )}
                        <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full ${tierCls}`}>
                          {entry.tier}
                        </span>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-black text-lg leading-tight">{entry.displayName}</h3>
                      <span className="text-xs font-semibold opacity-80 inline-flex items-center space-x-1 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        <span>
                          {entry.district}
                          {entry.state ? `, ${entry.state}` : ''}
                        </span>
                      </span>
                    </div>

                    {/* Mini Sparkline in Podium Card */}
                    <div className="pt-2 border-t border-black/10 flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase opacity-80 flex items-center space-x-1">
                        <Activity className="w-3 h-3" />
                        <span>7d Trend:</span>
                      </span>
                      <D3Sparkline
                        data={podiumTrend.values}
                        width={84}
                        height={22}
                        color={entry.rank === 1 ? '#78350F' : '#0757D5'}
                        gradientId={`podium-spark-${entry.rank}`}
                        showEndDot={false}
                      />
                    </div>

                    <div className="pt-2 border-t border-black/10 flex items-end justify-between">
                      <div>
                        <span className="text-[10px] font-black uppercase opacity-75 block">Total Loyalty</span>
                        <span className="text-2xl font-black">{entry.totalPoints.toLocaleString()} pts</span>
                      </div>
                      <div className="text-right text-xs font-bold">
                        <span className="inline-flex items-center space-x-1">
                          <Users className="w-3.5 h-3.5" />
                          <span>
                            {entry.referralsCount} Ref{entry.referralsCount === 1 ? '' : 's'}
                          </span>
                        </span>
                        <span className="block text-[11px] opacity-80">
                          +{entry.referralBonusPoints.toLocaleString()} ref pts
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-blue-50/60 border border-blue-200 rounded-2xl p-6 text-center space-y-2">
              <p className="text-sm font-bold text-[var(--sainex-ink)]">
                No members found yet for district &quot;{registeredDistrict}&quot;.
              </p>
              <button
                type="button"
                onClick={() => setLeaderboardScope('global')}
                className="text-xs font-black text-[var(--sainex-primary)] hover:underline inline-flex items-center space-x-1"
              >
                <span>Switch to Global Leaderboard</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Search, Scope Filter (Global vs My District) & Native Share Button */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/90 border border-slate-200 rounded-2xl p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              {/* Dropdown Filter: Global vs My District */}
              <div className="flex items-center gap-2 shrink-0">
                <label
                  htmlFor="leaderboard-scope-select"
                  className="text-xs font-bold text-slate-600 flex items-center space-x-1 shrink-0"
                >
                  <Globe className="w-3.5 h-3.5 text-[var(--sainex-primary)]" />
                  <span>Leaderboard Filter:</span>
                </label>
                <select
                  id="leaderboard-scope-select"
                  value={leaderboardScope}
                  onChange={e => setLeaderboardScope(e.target.value as 'global' | 'district')}
                  aria-label="Filter leaderboard between Global and My District"
                  className="bg-white border border-slate-300 focus:border-[var(--sainex-primary)] focus:ring-2 focus:ring-[var(--sainex-primary)]/15 rounded-xl px-3 py-2 text-xs font-bold text-[var(--sainex-ink)] outline-none shadow-xs cursor-pointer"
                >
                  <option value="global">🌍 Global Leaderboard (All Districts)</option>
                  <option value="district">📍 My District ({registeredDistrict})</option>
                </select>
              </div>

              {/* Search Participants by Name or ID */}
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search participant by name or ID (e.g., APP2026-... or SNX-...)"
                  aria-label="Search leaderboard participants by name or ID"
                  className="w-full bg-white border border-slate-200 focus:border-[var(--sainex-primary)] focus:ring-2 focus:ring-[var(--sainex-primary)]/15 rounded-xl pl-10 pr-9 py-2 text-xs sm:text-sm text-[var(--sainex-ink)] placeholder:text-slate-400 outline-none transition"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear participant search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Native Web Share Button */}
              <button
                type="button"
                onClick={handleNativeShare}
                title={
                  currentEntry
                    ? `Share Rank #${currentEntry.rank} & ${currentEntry.totalPoints.toLocaleString()} pts via native Share dialog`
                    : 'Share leaderboard standings via native Share dialog'
                }
                aria-label="Share referral rank and points via native Share dialog"
                className="group inline-flex items-center justify-center space-x-1.5 bg-[var(--sainex-primary)] hover:bg-blue-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all duration-200 shrink-0"
              >
                {nativeShareStatus === 'shared' || nativeShareStatus === 'fallback' ? (
                  <Check className="w-4 h-4 text-emerald-300" />
                ) : (
                  <Share2 className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
                )}
                <span>
                  {nativeShareStatus === 'shared'
                    ? 'Shared!'
                    : nativeShareStatus === 'fallback'
                    ? 'Copied & Shared'
                    : 'Share'}
                </span>
              </button>

              {/* Export to CSV Button */}
              <button
                type="button"
                onClick={handleExportLeaderboardCsv}
                disabled={filteredEntries.length === 0}
                title="Download displayed leaderboard standings as a CSV spreadsheet"
                aria-label="Export leaderboard data to CSV"
                className="group inline-flex items-center justify-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-sm hover:shadow-md hover:-translate-y-0.5 active:scale-95 transition-all duration-200 shrink-0"
              >
                {exportedCsv ? (
                  <Check className="w-4 h-4 text-emerald-100" />
                ) : (
                  <Download className="w-4 h-4 transition-transform duration-200 group-hover:translate-y-0.5" />
                )}
                <span>{exportedCsv ? 'CSV Exported!' : 'Export to CSV'}</span>
              </button>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2 text-xs font-bold text-slate-600 shrink-0">
              {leaderboardScope === 'district' ? (
                <span className="bg-blue-100 text-[var(--sainex-primary)] px-2.5 py-1 rounded-lg">
                  📍 {registeredDistrict}: {filteredEntries.length} of {scopedEntries.length}
                </span>
              ) : (
                <span>
                  Showing <span className="text-[var(--sainex-primary)] font-black">{filteredEntries.length}</span> of{' '}
                  <span className="text-[var(--sainex-ink)] font-black">{entries.length}</span> participant
                  {entries.length === 1 ? '' : 's'}
                </span>
              )}
            </div>
          </div>

          {leaderboardScope === 'district' && (
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--sainex-ink)]">
                Showing registered participants from{' '}
                <span className="text-[var(--sainex-primary)] font-black">{registeredDistrict}</span> (District Standings)
              </span>
              <button
                type="button"
                onClick={() => setLeaderboardScope('global')}
                className="text-[var(--sainex-primary)] font-black hover:underline"
              >
                Switch to Global Leaderboard &rarr;
              </button>
            </div>
          )}

          {/* Full Ranked Leaderboard List with D3 Sparkline inside each row */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase text-[11px] font-black border-b border-slate-200">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Badge</th>
                  <th className="py-3 px-4">Friends Referred</th>
                  <th className="py-3 px-4">Referral Bonus</th>
                  <th className="py-3 px-4">
                    <span className="inline-flex items-center space-x-1">
                      <Activity className="w-3.5 h-3.5 text-[var(--sainex-primary)]" />
                      <span>7-Day Trend (D3)</span>
                    </span>
                  </th>
                  <th className="py-3 px-4 text-right">Total Loyalty Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center space-y-3">
                      <p className="text-sm font-bold text-slate-600">
                        {searchQuery
                          ? `No participants found matching "${searchQuery.trim()}".`
                          : `No participants found in ${registeredDistrict}.`}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="inline-flex items-center space-x-1.5 bg-[var(--sainex-primary)] hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-xl text-xs transition"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Clear Search</span>
                          </button>
                        )}
                        {leaderboardScope === 'district' && (
                          <button
                            type="button"
                            onClick={() => setLeaderboardScope('global')}
                            className="inline-flex items-center space-x-1.5 bg-slate-100 hover:bg-slate-200 text-[var(--sainex-ink)] font-bold px-4 py-2 rounded-xl text-xs transition"
                          >
                            <Globe className="w-3.5 h-3.5" />
                            <span>View Global Leaderboard</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((entry, idx) => {
                    const isYou = Boolean(currentReferralCode && entry.referralCode === currentReferralCode);
                    const tierCls = TIER_BADGE_STYLES[entry.tier] || TIER_BADGE_STYLES.Bronze;
                    const trend = compute7DayPointsTrend(entry);

                    return (
                      <tr
                        key={`${entry.applicationId || entry.referralCode || 'row'}-${entry.rank}-${idx}`}
                        className={isYou ? 'bg-blue-50/70 font-bold' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3 px-4 font-black text-[var(--sainex-ink)]">
                          <span className="inline-flex items-center space-x-1">
                            <span>
                              {leaderboardScope === 'district' && entry.districtRank
                                ? `#${entry.districtRank}`
                                : `#${entry.rank}`}
                            </span>
                            {entry.rank === 1 && <Sparkles className="w-3.5 h-3.5 text-amber-500" />}
                          </span>
                          {leaderboardScope === 'district' && (
                            <span className="block text-[10px] text-slate-400 font-semibold">
                              (Global #{entry.rank})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-[var(--sainex-ink)]">{entry.displayName}</span>
                            {isYou && (
                              <span className="bg-[var(--sainex-primary)] text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                                YOU
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryTargetCode(entry.referralCode);
                                setRankHistoryModalOpen(true);
                              }}
                              title={`View 7-day rank history for ${entry.displayName}`}
                              className="text-slate-400 hover:text-[var(--sainex-primary)] p-0.5 rounded transition"
                            >
                              <History className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-[11px] text-slate-500 block">
                            {entry.district}
                            {(entry.applicationId || entry.referralCode) && (
                              <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                                • {entry.applicationId || entry.referralCode}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`text-[11px] font-black px-2.5 py-0.5 rounded-full inline-flex items-center space-x-1 ${tierCls}`}
                          >
                            <Award className="w-3 h-3" />
                            <span>{entry.tier}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 font-bold text-[var(--sainex-ink)]">
                          {entry.referralsCount} friend{entry.referralsCount === 1 ? '' : 's'}
                        </td>
                        <td className="py-3 px-4 font-bold text-emerald-700">
                          +{entry.referralBonusPoints.toLocaleString()} pts
                        </td>

                        {/* Mini D3.js Sparkline Column */}
                        <td className="py-3 px-4">
                          <div className="flex items-center space-x-2.5">
                            <D3Sparkline
                              data={trend.values}
                              width={96}
                              height={28}
                              color={isYou ? '#0757D5' : entry.rank === 1 ? '#D97706' : '#059669'}
                              gradientId={`spark-${entry.rank}-${entry.referralCode || idx}`}
                            />
                            <div className="text-right shrink-0">
                              <span className="text-[11px] font-black text-emerald-700 block">
                                +{trend.totalGain7d.toLocaleString()}
                              </span>
                              <span className="text-[9px] text-slate-400 font-bold block uppercase tracking-tight">
                                7d pts
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right font-black text-[var(--sainex-primary)]">
                          {entry.totalPoints.toLocaleString()} pts
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Dynamic Social Sharing Bar & Live Open Graph Preview Card */}
          <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-[var(--sainex-primary)]">
                    Share Live Leaderboard Standings
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPreviewPanel(prev => !prev)}
                    className="inline-flex items-center space-x-1 text-[11px] font-bold bg-white text-[var(--sainex-ink)] border border-blue-200 hover:bg-blue-100/60 px-2.5 py-0.5 rounded-full transition"
                  >
                    <Eye className="w-3 h-3 text-[var(--sainex-primary)]" />
                    <span>{showPreviewPanel ? 'Hide Social Preview' : 'Show Social Preview'}</span>
                  </button>
                </div>
                <p className="text-xs text-slate-700 font-medium line-clamp-2">{shareMessage}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {/* View My Rank History button in bottom sharing bar */}
                <button
                  type="button"
                  onClick={() => {
                    setHistoryTargetCode(currentEntry?.referralCode || entries[0]?.referralCode || '');
                    setRankHistoryModalOpen(true);
                  }}
                  className="inline-flex items-center space-x-1.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold px-3.5 py-2.5 rounded-xl text-xs shadow-sm hover:shadow-md transition"
                >
                  <TrendingUp className="w-4 h-4 text-amber-300" />
                  <span>Rank History</span>
                </button>

                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => syncOpenGraphHeadTags('WhatsApp')}
                  className="group inline-flex items-center space-x-1.5 bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-sm hover:shadow-lg hover:shadow-[#25D366]/35 hover:-translate-y-0.5 hover:scale-105 active:scale-95 transition-all duration-200 ease-out"
                >
                  <MessageCircle className="w-4 h-4 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-12" />
                  <span>Share on WhatsApp</span>
                </a>
                <a
                  href={facebookShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => syncOpenGraphHeadTags('Facebook')}
                  className="group inline-flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-sm hover:shadow-lg hover:shadow-blue-600/35 hover:-translate-y-0.5 hover:scale-105 active:scale-95 transition-all duration-200 ease-out"
                >
                  <Share2 className="w-4 h-4 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12" />
                  <span>Share on Facebook</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopyMyRank}
                  title={
                    currentEntry
                      ? `Copy your Rank #${currentEntry.rank} leaderboard status link`
                      : 'Copy leaderboard status link'
                  }
                  className="inline-flex items-center space-x-1.5 bg-amber-400 hover:bg-amber-300 text-[var(--sainex-ink)] font-black px-4 py-2.5 rounded-xl text-xs shadow-sm transition hover:-translate-y-0.5 active:scale-95"
                >
                  {copiedRankLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Link2 className="w-4 h-4" />}
                  <span>{copiedRankLink ? 'Rank Link Copied!' : 'Copy My Rank'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    syncOpenGraphHeadTags('Copy Link');
                    await copyTextSafe(shareMessage);
                    setCopiedShare(true);
                    setTimeout(() => setCopiedShare(false), 2000);
                  }}
                  className="inline-flex items-center space-x-1.5 bg-[var(--sainex-ink)] hover:bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-sm transition"
                >
                  {copiedShare ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedShare ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {showPreviewPanel && renderSocialPreviewCard(false)}
          </div>
        </div>
      )}

      {/* District-Specific Offers Section */}
      <div className="pt-4 border-t border-slate-100 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center space-x-1.5 bg-emerald-100 text-emerald-900 text-[11px] font-black px-3 py-1 rounded-full uppercase tracking-wider">
                <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                <span>District-Specific Offers</span>
              </span>
              {registeredDistrict &&
                districtOffers?.district.toLowerCase() === registeredDistrict.toLowerCase() && (
                  <span className="bg-blue-100 text-[var(--sainex-primary)] text-[11px] font-black px-2.5 py-0.5 rounded-full">
                    Your Registered District
                  </span>
                )}
              {districtOffers?.extraDiscountPercent ? (
                <span className="bg-amber-100 text-amber-900 text-[11px] font-black px-2.5 py-0.5 rounded-full inline-flex items-center space-x-1">
                  <Zap className="w-3 h-3 text-amber-600" />
                  <span>+{districtOffers.extraDiscountPercent}% Local Hub Bonus</span>
                </span>
              ) : null}
            </div>
            <h3 className="text-lg sm:text-xl font-black text-[var(--sainex-ink)]">
              Active TV Discounts for {districtOffers?.district || activeOfferDistrict}
              {districtOffers?.state ? `, ${districtOffers.state}` : ''}
            </h3>
            {districtOffers && (
              <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center space-x-1 font-semibold text-emerald-700">
                  <Truck className="w-3.5 h-3.5" />
                  <span>{districtOffers.deliveryEta}</span>
                </span>
                <span>•</span>
                <span className="font-semibold text-[var(--sainex-ink)]">{districtOffers.hubLocalPerk}</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="district-offer-select" className="text-xs font-bold text-slate-500">
              District Hub:
            </label>
            <select
              id="district-offer-select"
              value={districtOffers?.district || activeOfferDistrict}
              onChange={e => setSelectedDistrict(e.target.value)}
              className="bg-slate-50 border border-slate-200 focus:border-[var(--sainex-primary)] rounded-xl px-3 py-2 text-xs font-bold text-[var(--sainex-ink)] outline-none"
            >
              {registeredDistrict &&
                !(districtOffers?.availableDistricts || []).some(
                  d => d.toLowerCase() === registeredDistrict.toLowerCase()
                ) && <option value={registeredDistrict}>{registeredDistrict} (Registered)</option>}
              {(districtOffers?.availableDistricts || [activeOfferDistrict]).map(dist => (
                <option key={dist} value={dist}>
                  {dist}
                  {registeredDistrict && dist.toLowerCase() === registeredDistrict.toLowerCase()
                    ? ' (Your District)'
                    : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {districtLoading && !districtOffers ? (
          <div className="py-8 text-center text-xs font-bold text-slate-500">
            Loading location-based TV discounts for {activeOfferDistrict}...
          </div>
        ) : districtOffers && districtOffers.offers.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {districtOffers.offers.map(item => (
              <div
                key={`${districtOffers.district}-${item.id}`}
                className="group bg-gradient-to-br from-slate-50 via-white to-blue-50/40 border border-blue-100 hover:border-blue-300 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs hover:shadow-md transition"
              >
                <div className="flex gap-3.5 items-start">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="bg-[var(--sainex-ink)] text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                        {item.size}
                      </span>
                      <span className="bg-emerald-600 text-white text-[10px] font-black px-2 py-0.5 rounded-full">
                        {item.discount}
                      </span>
                      <span className="bg-amber-300 text-[var(--sainex-ink)] text-[10px] font-black px-2 py-0.5 rounded-full">
                        {item.subsidyPercent}% Subsidy
                      </span>
                    </div>
                    <h4 className="font-black text-sm text-[var(--sainex-ink)] leading-snug line-clamp-2">
                      {item.name}
                    </h4>
                    <div className="flex items-baseline gap-2">
                      <span className="text-base font-black text-[var(--sainex-primary)]">
                        ₹{item.price.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs text-slate-400 line-through">
                        ₹{item.originalPrice.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700">
                        (₹{item.monthlySubsidy.toLocaleString('en-IN')}/mo × {item.defaultMonths}m)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-blue-100 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center space-x-1.5 font-bold text-slate-700 truncate">
                    <Tag className="w-3.5 h-3.5 text-[var(--sainex-primary)] shrink-0" />
                    <span className="truncate">{item.localOffer}</span>
                  </span>
                  <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full shrink-0">
                    {item.stockCount} In Hub
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] font-bold text-slate-500">
                    Exchange Bonus up to ₹{item.exchangeBonus.toLocaleString('en-IN')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (onApplyDistrictOffer) {
                        onApplyDistrictOffer({
                          ...item,
                          district: districtOffers.district,
                          state: districtOffers.state,
                        });
                      } else if (onNavigateApply) {
                        onNavigateApply();
                      }
                    }}
                    className="inline-flex items-center space-x-1.5 bg-[var(--sainex-primary)] hover:bg-blue-700 text-white font-bold px-3.5 py-2 rounded-xl text-xs shadow-xs transition shrink-0"
                  >
                    <span>Claim {districtOffers.district} Offer</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* 7-DAY RANK HISTORY TREND MODAL */}
      {rankHistoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-blue-200 rounded-3xl shadow-2xl max-w-xl w-full p-6 sm:p-7 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <span className="inline-flex items-center space-x-1.5 bg-gradient-to-r from-indigo-100 to-blue-100 text-indigo-900 text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider">
                  <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                  <span>7-Day Rank Trend</span>
                </span>
                <h3 className="text-xl font-black text-[var(--sainex-ink)]">
                  Referral Rank Progression
                </h3>
                <p className="text-xs text-slate-600">
                  Daily rank movements, milestones, and point changes over the past 7 days.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRankHistoryModalOpen(false)}
                aria-label="Close rank history modal"
                className="text-slate-400 hover:text-slate-700 p-1 rounded-xl hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target participant switch */}
            <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3">
              <div className="flex items-center space-x-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[var(--sainex-primary)] text-white font-black text-xs flex items-center justify-center shrink-0">
                  #{activeHistoryEntry?.rank}
                </span>
                <div className="min-w-0">
                  <span className="font-bold text-xs text-[var(--sainex-ink)] block truncate">
                    {activeHistoryEntry?.displayName}
                    {currentEntry && activeHistoryEntry?.referralCode === currentEntry.referralCode && (
                      <span className="ml-1 text-[10px] text-[var(--sainex-primary)] font-black">(You)</span>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-500 block truncate">
                    {activeHistoryEntry?.district} • {activeHistoryEntry?.tier} Badge
                  </span>
                </div>
              </div>

              {entries.length > 1 && (
                <div className="shrink-0">
                  <select
                    value={activeHistoryEntry?.referralCode || ''}
                    onChange={e => setHistoryTargetCode(e.target.value)}
                    aria-label="Select participant to view rank history"
                    className="bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[var(--sainex-ink)] outline-none"
                  >
                    {entries.map(e => (
                      <option key={e.referralCode} value={e.referralCode}>
                        #{e.rank} {e.displayName} ({e.totalPoints} pts)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 4 Summary Stat Badges */}
            {rankHistoryData && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="bg-blue-50/80 border border-blue-100 rounded-2xl p-3 text-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Current Rank</span>
                  <span className="text-lg font-black text-[var(--sainex-primary)]">#{rankHistoryData.currentRank}</span>
                </div>
                <div className="bg-emerald-50/80 border border-emerald-100 rounded-2xl p-3 text-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">7-Day Climb</span>
                  <span className="text-lg font-black text-emerald-700">
                    {rankHistoryData.netRankChange > 0
                      ? `▲ +${rankHistoryData.netRankChange}`
                      : rankHistoryData.netRankChange === 0
                      ? 'Steady'
                      : `▼ ${rankHistoryData.netRankChange}`}
                  </span>
                </div>
                <div className="bg-amber-50/80 border border-amber-100 rounded-2xl p-3 text-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Peak Rank</span>
                  <span className="text-lg font-black text-amber-700">#{rankHistoryData.peakRank}</span>
                </div>
                <div className="bg-purple-50/80 border border-purple-100 rounded-2xl p-3 text-center">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Points Added</span>
                  <span className="text-lg font-black text-purple-700">
                    +{rankHistoryData.pointsGained7d.toLocaleString()}
                  </span>
                </div>
              </div>
            )}

            {/* D3 Rank Trend Chart */}
            {rankHistoryData && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                  <span className="flex items-center space-x-1.5">
                    <Activity className="w-3.5 h-3.5 text-[var(--sainex-primary)]" />
                    <span>D3.js 7-Day Inverted Rank Progression</span>
                  </span>
                  <span className="text-[10px] text-slate-400">Higher position = Better standing</span>
                </div>
                <D3RankHistoryChart history={rankHistoryData.history} width={500} height={150} />
              </div>
            )}

            {/* Day-by-Day Progression List */}
            {rankHistoryData && (
              <div className="space-y-2">
                <span className="text-xs font-black uppercase tracking-wider text-[var(--sainex-ink)] block">
                  Daily Movement Log
                </span>
                <div className="max-h-48 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs">
                  {rankHistoryData.history
                    .slice()
                    .reverse()
                    .map((item, idx) => (
                      <div
                        key={idx}
                        className={`p-2.5 flex items-center justify-between gap-3 ${
                          idx === 0 ? 'bg-blue-50/50 font-bold' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-[var(--sainex-ink)] text-white font-black text-xs flex items-center justify-center shrink-0">
                            #{item.rank}
                          </span>
                          <div className="min-w-0">
                            <span className="font-bold text-[var(--sainex-ink)] block truncate">{item.dayLabel}</span>
                            <span className="text-[10px] text-slate-500 block truncate">{item.event}</span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-black text-[var(--sainex-primary)] block">
                            {item.points.toLocaleString()} pts
                          </span>
                          {item.deltaRank > 0 ? (
                            <span className="text-[10px] font-bold text-emerald-700">
                              ▲ +{item.deltaRank} rank{item.deltaRank === 1 ? '' : 's'}
                            </span>
                          ) : item.deltaRank < 0 ? (
                            <span className="text-[10px] font-bold text-red-600">
                              ▼ {item.deltaRank}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-slate-400">Steady</span>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={handleCopyMyRank}
                className="inline-flex items-center space-x-1.5 bg-[var(--sainex-ink)] hover:bg-slate-800 text-white font-bold px-4 py-2.5 rounded-xl text-xs transition"
              >
                {copiedRankLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                <span>{copiedRankLink ? 'Rank Link Copied!' : 'Copy Rank Status'}</span>
              </button>

              <div className="flex items-center gap-2">
                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold px-3.5 py-2.5 rounded-xl text-xs transition shadow-xs"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Share</span>
                </a>
                <button
                  type="button"
                  onClick={() => setRankHistoryModalOpen(false)}
                  className="bg-slate-100 hover:bg-slate-200 text-[var(--sainex-ink)] font-bold px-4 py-2.5 rounded-xl text-xs transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
