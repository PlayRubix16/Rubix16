import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Hammer,
  Pencil,
  Play,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { renderBaseplateThumbnail } from '../lib/baseplateAssets';
import { isRubix16Admin } from '../lib/badges';
import type { PublishedGameRecord } from '../types/studio';
import { AdminBadge } from './AdminBadge';

export interface BaseplateGameState {
  favorited: boolean;
  following: boolean;
  vote: 'up' | 'down' | null;
  visits: number;
  favoritesCount: number;
  likesCount: number;
  dislikesCount: number;
  hasPlayed: boolean;
}

interface GameCardProps {
  gameState: BaseplateGameState;
  onOpenDetail: () => void;
}

export const BaseplateGameCard: React.FC<GameCardProps> = ({
  gameState,
  onOpenDetail,
}) => {
  const thumbUrl = useMemo(() => renderBaseplateThumbnail('1:1'), []);
  const totalVotes = gameState.likesCount + gameState.dislikesCount;
  const likePercent =
    totalVotes === 0 ? 100 : Math.round((gameState.likesCount / totalVotes) * 100);

  return (
    <button
      type="button"
      onClick={onOpenDetail}
      className="group w-[172px] bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.14)] hover:shadow-[0_3px_10px_rgba(0,0,0,0.18)] overflow-hidden text-left transition-shadow cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0074bd]"
    >
      <div className="w-full aspect-square bg-[#8ecaff] overflow-hidden border-b border-[#ececec]">
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt="Baseplate by Rubix16"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-150 select-none"
          />
        ) : (
          <div className="w-full h-full bg-[#635F62]" />
        )}
      </div>

      <div className="p-2.5">
        <div className="text-[15px] font-semibold text-[#191919] truncate group-hover:text-[#0074bd] transition-colors">
          Baseplate
        </div>
        <div className="text-[12px] text-[#757575] truncate mt-0.5 flex items-center gap-1">
          <span>By Rubix16</span>
          <AdminBadge variant="compact" />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11.5px] text-[#757575] tabular-nums">
          <span>
            {gameState.visits.toLocaleString()}{' '}
            {gameState.visits === 1 ? 'Visit' : 'Visits'}
          </span>
          <span className="inline-flex items-center gap-1">
            <ThumbsUp className="w-3 h-3 text-[#757575]" />
            <span>{likePercent}%</span>
          </span>
        </div>
        <div className="mt-1.5 h-[4px] w-full bg-[#d8d8d8] rounded-[1px] overflow-hidden flex">
          <div
            className="h-full bg-[#02b757]"
            style={{ width: `${likePercent}%` }}
          />
          {totalVotes > 0 && likePercent < 100 && (
            <div
              className="h-full bg-[#d9534f]"
              style={{ width: `${100 - likePercent}%` }}
            />
          )}
        </div>
      </div>
    </button>
  );
};

interface PublishedGameCardProps {
  game: PublishedGameRecord;
  onOpenDetail: () => void;
}

export const PublishedGameCard: React.FC<PublishedGameCardProps> = ({
  game,
  onOpenDetail,
}) => {
  return (
    <button
      type="button"
      onClick={onOpenDetail}
      className="group w-[172px] bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.14)] hover:shadow-[0_3px_10px_rgba(0,0,0,0.18)] overflow-hidden text-left transition-shadow cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0074bd]"
    >
      <div className="w-full aspect-square bg-[#8ecaff] overflow-hidden border-b border-[#ececec]">
        {game.iconDataUrl ? (
          <img
            src={game.iconDataUrl}
            alt={`${game.title} by ${game.creatorUsername}`}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-150 select-none"
          />
        ) : (
          <div className="w-full h-full bg-[#635F62]" />
        )}
      </div>

      <div className="p-2.5">
        <div className="text-[15px] font-semibold text-[#191919] truncate group-hover:text-[#0074bd] transition-colors">
          {game.title}
        </div>
        <div className="text-[12px] text-[#757575] truncate mt-0.5 flex items-center gap-1">
          <span className="truncate">By {game.creatorUsername}</span>
          {isRubix16Admin(game.creatorUsername) && <AdminBadge variant="compact" />}
        </div>
        <div className="mt-2 flex items-center justify-between text-[11.5px] text-[#757575] tabular-nums">
          <span>
            {game.visits.toLocaleString()} {game.visits === 1 ? 'Visit' : 'Visits'}
          </span>
          <span>{game.bricks.length} Parts</span>
        </div>
        <div className="mt-1.5 h-[4px] w-full bg-[#d8d8d8] rounded-[1px] overflow-hidden">
          <div className="h-full bg-[#02b757] w-full" />
        </div>
      </div>
    </button>
  );
};

interface GamesSectionProps {
  mode: 'directory' | 'detail';
  searchQuery: string;
  gameState: BaseplateGameState;
  publishedGames: PublishedGameRecord[];
  selectedGame: PublishedGameRecord | null;
  currentUserUid: string;
  isAdmin: boolean;
  onClearSearch: () => void;
  onOpenDetail: () => void;
  onSelectPublishedGame: (game: PublishedGameRecord) => void;
  onBackToDirectory: () => void;
  onPlayBaseplate: () => void;
  onPlayPublishedGame: (game: PublishedGameRecord) => void;
  onEditPublishedGame: (game: PublishedGameRecord) => void;
  onDeletePublishedGame: (game: PublishedGameRecord) => Promise<void>;
  onOpenStudio: () => void;
  onToggleFavorite: () => void;
  onToggleFollow: () => void;
  onSetVote: (vote: 'up' | 'down') => void;
}

function formatGameDate(game: PublishedGameRecord, field: 'createdAt' | 'updatedAt'): string {
  const ts = game[field];
  if (!ts) return 'Today';
  try {
    return ts.toDate().toLocaleDateString('en-US', {
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'Today';
  }
}

export const GamesSection: React.FC<GamesSectionProps> = ({
  mode,
  searchQuery,
  gameState,
  publishedGames,
  selectedGame,
  currentUserUid,
  isAdmin,
  onClearSearch,
  onOpenDetail,
  onSelectPublishedGame,
  onBackToDirectory,
  onPlayBaseplate,
  onPlayPublishedGame,
  onEditPublishedGame,
  onDeletePublishedGame,
  onOpenStudio,
  onToggleFavorite,
  onToggleFollow,
  onSetVote,
}) => {
  const [detailTab, setDetailTab] = useState<'about' | 'store' | 'servers'>('about');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const heroThumbUrl = useMemo(() => renderBaseplateThumbnail('16:9'), []);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchesBaseplate =
    !normalizedQuery ||
    'baseplate'.includes(normalizedQuery) ||
    'rubix16'.includes(normalizedQuery);

  const filteredPublishedGames = useMemo(() => {
    if (!normalizedQuery) return publishedGames;
    return publishedGames.filter(
      (g) =>
        g.title.toLowerCase().includes(normalizedQuery) ||
        g.creatorUsername.toLowerCase().includes(normalizedQuery) ||
        g.description.toLowerCase().includes(normalizedQuery)
    );
  }, [publishedGames, normalizedQuery]);

  if (mode === 'directory') {
    const hasAnyMatch = matchesBaseplate || filteredPublishedGames.length > 0;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-[28px] font-light text-[#191919]">Games</h1>
            {normalizedQuery && (
              <div className="flex items-center gap-2 text-[13.5px] text-[#606266]">
                <span>
                  Showing results for <strong>“{searchQuery}”</strong>
                </span>
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="text-[#00a2ff] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenStudio}
            className="h-[34px] px-3.5 bg-[#02b757] hover:bg-[#00a250] text-white text-[13.5px] font-semibold rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Hammer className="w-4 h-4" />
            <span>Create in Studio</span>
          </button>
        </div>

        {!hasAnyMatch ? (
          <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-9 text-center">
            <p className="text-[15px] text-[#606266]">
              No games matched “{searchQuery}”.
            </p>
            <button
              type="button"
              onClick={onClearSearch}
              className="mt-3 px-4 py-1.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13.5px] font-semibold rounded-[3px] cursor-pointer"
            >
              Show All Games
            </button>
          </div>
        ) : (
          <>
            {/* Community Published Games Row */}
            {filteredPublishedGames.length > 0 && (
              <section aria-labelledby="games-community-heading">
                <div className="flex items-center justify-between mb-3">
                  <h2
                    id="games-community-heading"
                    className="text-[20px] font-light text-[#191919]"
                  >
                    Community Games ({filteredPublishedGames.length})
                  </h2>
                </div>
                <div className="flex flex-wrap gap-4">
                  {filteredPublishedGames.map((game) => (
                    <PublishedGameCard
                      key={game.id}
                      game={game}
                      onOpenDetail={() => {
                        setConfirmingDelete(false);
                        setDetailTab('about');
                        onSelectPublishedGame(game);
                      }}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Classic 2016 Featured / Official Row */}
            {matchesBaseplate && (
              <section aria-labelledby="games-featured-heading">
                <div className="flex items-center justify-between mb-3">
                  <h2
                    id="games-featured-heading"
                    className="text-[20px] font-light text-[#191919]"
                  >
                    Rubix16 Classics
                  </h2>
                </div>

                <div className="flex flex-wrap gap-4">
                  <BaseplateGameCard
                    gameState={gameState}
                    onOpenDetail={() => {
                      setConfirmingDelete(false);
                      setDetailTab('about');
                      onOpenDetail();
                    }}
                  />
                </div>
              </section>
            )}
          </>
        )}
      </div>
    );
  }

  // Published Studio Game Detail View
  if (selectedGame) {
    const canEdit = selectedGame.creatorUid === currentUserUid;
    const canDelete = canEdit || isAdmin;

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBackToDirectory}
          className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#0074bd] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Games</span>
        </button>

        {/* Top Hero Card: Custom 16:9 Thumbnail + Title / Creator / Play / Owner Tools */}
        <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.14)] p-4 sm:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-7 bg-[#8ecaff] rounded-[2px] overflow-hidden border border-[#e0e0e0] aspect-video flex items-center justify-center">
              {selectedGame.thumbnailDataUrl ? (
                <img
                  src={selectedGame.thumbnailDataUrl}
                  alt={`${selectedGame.title} thumbnail`}
                  className="w-full h-full object-cover select-none"
                />
              ) : (
                <div className="w-full h-full bg-[#635F62]" />
              )}
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between">
              <div>
                <h1 className="text-[26px] sm:text-[30px] font-semibold text-[#191919] leading-tight break-words">
                  {selectedGame.title}
                </h1>
                <p className="mt-1 text-[14px] text-[#757575] flex items-center gap-1.5 flex-wrap">
                  <span>By</span>
                  <span className="text-[#00a2ff] font-semibold">
                    {selectedGame.creatorUsername}
                  </span>
                  {isRubix16Admin(selectedGame.creatorUsername) && (
                    <AdminBadge variant="inline" />
                  )}
                </p>
              </div>

              <div className="my-5 py-5 border-y border-[#e6e6e6] space-y-2.5">
                <button
                  type="button"
                  onClick={() => onPlayPublishedGame(selectedGame)}
                  className="w-full h-[52px] bg-[#02b757] hover:bg-[#00a250] active:bg-[#008e45] text-white text-[20px] font-semibold rounded-[3px] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                >
                  <Play className="w-5 h-5 fill-white" />
                  <span>Play</span>
                </button>

                {(canEdit || canDelete) && (
                  <div className="flex items-center gap-2 pt-1">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onEditPublishedGame(selectedGame)}
                        className="flex-1 h-[34px] px-3 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13px] font-semibold rounded-[3px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit in Studio</span>
                      </button>
                    )}

                    {canDelete && !confirmingDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(true)}
                        className="h-[34px] px-3 bg-white hover:bg-[#fff5f5] border border-[#e0b4b4] text-[#c92a2a] text-[13px] font-semibold rounded-[3px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}

                    {canDelete && confirmingDelete && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={async () => {
                            setDeleting(true);
                            try {
                              await onDeletePublishedGame(selectedGame);
                            } finally {
                              setDeleting(false);
                              setConfirmingDelete(false);
                            }
                          }}
                          className="h-[34px] px-3 bg-[#c92a2a] hover:bg-[#a61e1e] text-white text-[12.5px] font-semibold rounded-[3px] cursor-pointer whitespace-nowrap"
                        >
                          {deleting ? 'Deleting...' : 'Confirm Delete'}
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => setConfirmingDelete(false)}
                          className="h-[34px] px-2.5 text-[12.5px] font-semibold text-[#606266] hover:text-[#191919] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[12.5px] text-[#606266] tabular-nums">
                <span>
                  <strong className="text-[#191919]">
                    {selectedGame.visits.toLocaleString()}
                  </strong>{' '}
                  {selectedGame.visits === 1 ? 'Visit' : 'Visits'}
                </span>
                <span>
                  <strong className="text-[#191919]">{selectedGame.bricks.length}</strong>{' '}
                  Studio {selectedGame.bricks.length === 1 ? 'Part' : 'Parts'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width About / Store / Servers Tab Bar */}
        <div
          role="tablist"
          aria-label="Game details"
          className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] grid grid-cols-3 overflow-hidden"
        >
          {(
            [
              { id: 'about', label: 'About' },
              { id: 'store', label: 'Store' },
              { id: 'servers', label: 'Servers' },
            ] as { id: 'about' | 'store' | 'servers'; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={detailTab === tab.id}
              onClick={() => setDetailTab(tab.id)}
              className={`py-3 text-[15px] font-semibold text-center border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                detailTab === tab.id
                  ? 'text-[#191919] border-[#00a2ff]'
                  : 'text-[#606266] border-transparent hover:text-[#191919] hover:bg-[#f8f9fa]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {detailTab === 'about' && (
          <section className="space-y-2">
            <h2 className="text-[20px] font-light text-[#191919]">Description</h2>
            <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5">
              <div className="space-y-2.5 text-[14.5px] text-[#393b3d] leading-relaxed whitespace-pre-wrap break-words">
                {selectedGame.description ? (
                  <p>{selectedGame.description}</p>
                ) : (
                  <p className="text-[#8c8c8c]">
                    No description added by the creator yet.
                  </p>
                )}
              </div>

              <div className="mt-6 pt-5 border-t border-[#e6e6e6] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-center tabular-nums">
                <div>
                  <div className="text-[12px] text-[#8c8c8c]">Visits</div>
                  <div className="mt-1 text-[15px] font-semibold text-[#191919]">
                    {selectedGame.visits.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#8c8c8c]">Parts</div>
                  <div className="mt-1 text-[15px] font-semibold text-[#191919]">
                    {selectedGame.bricks.length}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#8c8c8c]">Created</div>
                  <div className="mt-1 text-[15px] font-semibold text-[#191919]">
                    {formatGameDate(selectedGame, 'createdAt')}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#8c8c8c]">Updated</div>
                  <div className="mt-1 text-[15px] font-semibold text-[#191919]">
                    {formatGameDate(selectedGame, 'updatedAt')}
                  </div>
                </div>
                <div>
                  <div className="text-[12px] text-[#8c8c8c]">Server Size</div>
                  <div className="mt-1 text-[15px] font-semibold text-[#191919]">1</div>
                </div>
                <div>
                  <div className="text-[12px] text-[#8c8c8c]">Genre</div>
                  <div className="mt-1 text-[15px] font-semibold text-[#191919]">All</div>
                </div>
              </div>
            </div>
          </section>
        )}

        {detailTab === 'store' && (
          <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-9 text-center">
            <p className="text-[15px] text-[#606266]">
              No passes or gear are available for {selectedGame.title} yet.
            </p>
          </section>
        )}

        {detailTab === 'servers' && (
          <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-[15px] font-semibold text-[#191919]">
                Browser Instance · {selectedGame.title}
              </div>
              <div className="text-[13px] text-[#757575] mt-0.5">
                0 of 1 players max · Rubix16 2016 WebGL Engine
              </div>
            </div>
            <button
              type="button"
              onClick={() => onPlayPublishedGame(selectedGame)}
              className="px-6 py-2 bg-[#02b757] hover:bg-[#00a250] text-white text-[14px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Join
            </button>
          </section>
        )}
      </div>
    );
  }

  // Classic 2016 Game Detail Page Layout (Built-in Baseplate by Rubix16)
  const likesCount = gameState.likesCount;
  const dislikesCount = gameState.dislikesCount;
  const favCount = gameState.favoritesCount;

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBackToDirectory}
        className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#0074bd] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Games</span>
      </button>

      {/* Top Hero Card: 16:9 Baseplate Render + Title / Play / Social Actions */}
      <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.14)] p-4 sm:p-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Widescreen Game Thumbnail */}
          <div className="lg:col-span-7 bg-[#8ecaff] rounded-[2px] overflow-hidden border border-[#e0e0e0] aspect-video flex items-center justify-center">
            {heroThumbUrl ? (
              <img
                src={heroThumbUrl}
                alt="Baseplate by Rubix16 studded 2016 world preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover select-none"
              />
            ) : (
              <div className="w-full h-full bg-[#635F62]" />
            )}
          </div>

          {/* Right Action Column */}
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div>
              <h1 className="text-[28px] sm:text-[32px] font-semibold text-[#191919] leading-tight">
                Baseplate
              </h1>
              <p className="mt-1 text-[14px] text-[#757575] flex items-center gap-1.5">
                <span>By</span>
                <span className="text-[#00a2ff] font-semibold">Rubix16</span>
                <AdminBadge variant="inline" />
              </p>
            </div>

            <div className="my-6 py-5 border-y border-[#e6e6e6] space-y-2.5">
              <button
                type="button"
                onClick={onPlayBaseplate}
                className="w-full h-[52px] bg-[#02b757] hover:bg-[#00a250] active:bg-[#008e45] text-white text-[20px] font-semibold rounded-[3px] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Play className="w-5 h-5 fill-white" />
                <span>Play</span>
              </button>
            </div>

            {/* Classic 2016 Favorite / Follow / Vote Bar */}
            <div className="flex items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={onToggleFavorite}
                  className="flex flex-col items-center gap-1 text-[12px] text-[#606266] hover:text-[#191919] cursor-pointer"
                >
                  <Star
                    className={`w-5 h-5 ${
                      gameState.favorited
                        ? 'text-[#f5b400] fill-[#f5b400]'
                        : 'text-[#8c8c8c]'
                    }`}
                  />
                  <span>{gameState.favorited ? 'Favorited' : 'Favorite'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleFollow}
                  className="flex flex-col items-center gap-1 text-[12px] text-[#606266] hover:text-[#191919] cursor-pointer"
                >
                  <Bell
                    className={`w-5 h-5 ${
                      gameState.following
                        ? 'text-[#f28c28] fill-[#f28c28]'
                        : 'text-[#8c8c8c]'
                    }`}
                  />
                  <span>{gameState.following ? 'Following' : 'Follow'}</span>
                </button>
              </div>

              <div className="flex-1 max-w-[175px]">
                <div className="flex items-center justify-between text-[12px] tabular-nums mb-1">
                  <button
                    type="button"
                    onClick={() => onSetVote('up')}
                    aria-label="Thumbs up"
                    className={`inline-flex items-center gap-1 cursor-pointer ${
                      gameState.vote === 'up'
                        ? 'text-[#02b757] font-semibold'
                        : 'text-[#757575] hover:text-[#02b757]'
                    }`}
                  >
                    <ThumbsUp className="w-4 h-4" />
                    <span>{likesCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSetVote('down')}
                    aria-label="Thumbs down"
                    className={`inline-flex items-center gap-1 cursor-pointer ${
                      gameState.vote === 'down'
                        ? 'text-[#d9534f] font-semibold'
                        : 'text-[#757575] hover:text-[#d9534f]'
                    }`}
                  >
                    <span>{dislikesCount}</span>
                    <ThumbsDown className="w-4 h-4" />
                  </button>
                </div>

                <div className="h-[5px] w-full bg-[#d8d8d8] rounded-[2px] overflow-hidden flex">
                  <div
                    className="h-full bg-[#02b757]"
                    style={{
                      width:
                        likesCount + dislikesCount === 0
                          ? '100%'
                          : `${(likesCount / (likesCount + dislikesCount)) * 100}%`,
                    }}
                  />
                  <div
                    className="h-full bg-[#d9534f]"
                    style={{
                      width:
                        likesCount + dislikesCount === 0
                          ? '0%'
                          : `${(dislikesCount / (likesCount + dislikesCount)) * 100}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 2016 About / Store / Servers Tab Bar */}
      <div
        role="tablist"
        aria-label="Game details"
        className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] grid grid-cols-3 overflow-hidden"
      >
        {(
          [
            { id: 'about', label: 'About' },
            { id: 'store', label: 'Store' },
            { id: 'servers', label: 'Servers' },
          ] as { id: 'about' | 'store' | 'servers'; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={detailTab === tab.id}
            onClick={() => setDetailTab(tab.id)}
            className={`py-3 text-[15px] font-semibold text-center border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
              detailTab === tab.id
                ? 'text-[#191919] border-[#00a2ff]'
                : 'text-[#606266] border-transparent hover:text-[#191919] hover:bg-[#f8f9fa]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {detailTab === 'about' && (
        <section className="space-y-2">
          <h2 className="text-[20px] font-light text-[#191919]">Description</h2>
          <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5">
            <div className="space-y-2.5 text-[14.5px] text-[#393b3d] leading-relaxed">
              <p>
                A classic 2016 studded Baseplate built for Rubix16, playable right in your browser.
              </p>
              <p>
                Spawn on the classic SpawnLocation pad wearing your custom R6 body colors with authentic 2016 physics (Gravity 196.2, WalkSpeed 16, JumpPower 50), R6 jump &amp; walk animations, first-person zoom, Shift Lock, and classic Bubble Chat.
              </p>
              <p className="text-[#606266] text-[13.5px]">
                Controls: WASD to move · Space to jump · Drag mouse to rotate camera · Scroll or I/O to zoom · Shift for Shift Lock · Esc for Menu.
              </p>
            </div>

            {/* Classic 2016 Horizontal Game Stats Strip */}
            <div className="mt-6 pt-5 border-t border-[#e6e6e6] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-4 text-center tabular-nums">
              <div>
                <div className="text-[12px] text-[#8c8c8c]">Active</div>
                <div className="mt-1 text-[15px] font-semibold text-[#191919]">0</div>
              </div>
              <div>
                <div className="text-[12px] text-[#8c8c8c]">Favorites</div>
                <div className="mt-1 text-[15px] font-semibold text-[#191919]">
                  {favCount.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#8c8c8c]">Visits</div>
                <div className="mt-1 text-[15px] font-semibold text-[#191919]">
                  {gameState.visits.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#8c8c8c]">Created</div>
                <div className="mt-1 text-[15px] font-semibold text-[#191919]">
                  11/18/2016
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#8c8c8c]">Updated</div>
                <div className="mt-1 text-[15px] font-semibold text-[#191919]">
                  Today
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#8c8c8c]">Server Size</div>
                <div className="mt-1 text-[15px] font-semibold text-[#191919]">1</div>
              </div>
              <div>
                <div className="text-[12px] text-[#8c8c8c]">Genre</div>
                <div className="mt-1 text-[15px] font-semibold text-[#191919]">All</div>
              </div>
              <div>
                <div className="text-[12px] text-[#8c8c8c]">Allowed Gear</div>
                <div className="mt-1 text-[15px] font-semibold text-[#191919]">None</div>
              </div>
            </div>
          </div>
        </section>
      )}

      {detailTab === 'store' && (
        <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-9 text-center">
          <p className="text-[15px] text-[#606266]">
            No passes or gear are available for Baseplate yet.
          </p>
        </section>
      )}

      {detailTab === 'servers' && (
        <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[15px] font-semibold text-[#191919]">
              Browser Instance · Baseplate
            </div>
            <div className="text-[13px] text-[#757575] mt-0.5">
              0 of 1 players max · Local WebGL 2016 Engine
            </div>
          </div>
          <button
            type="button"
            onClick={onPlayBaseplate}
            className="px-6 py-2 bg-[#02b757] hover:bg-[#00a250] text-white text-[14px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Join
          </button>
        </section>
      )}
    </div>
  );
};
