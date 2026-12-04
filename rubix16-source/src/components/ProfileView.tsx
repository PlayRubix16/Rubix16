import React, { useEffect, useState } from 'react';
import type { BodyColors, PresenceStatus, UserProfile } from '../types/account';
import type { PublishedGameRecord } from '../types/studio';
import { BODY_PART_LABELS, getBrickColorName } from '../lib/avatars';
import { isRubix16Admin } from '../lib/badges';
import { getPresenceVisualMeta } from '../lib/presence';
import { BLURB_MAX_LENGTH } from '../lib/validation';
import { R6AvatarImage } from './R6AvatarImage';
import { R6ProfileViewer3D } from './R6ProfileViewer3D';
import { AdminBadge } from './AdminBadge';
import { PublishedGameCard } from './GamesSection';

interface ProfileViewProps {
  profile: UserProfile;
  bodyColors: BodyColors;
  joinDateLabel: string;
  friendsCount?: number;
  presenceStatus?: PresenceStatus;
  myPublishedGames?: PublishedGameRecord[];
  onSaveBlurb: (nextBlurb: string) => Promise<void>;
  onNavigateCharacter: () => void;
  onNavigateFriends?: () => void;
  onOpenPublishedGame?: (game: PublishedGameRecord) => void;
  onOpenStudio?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  bodyColors,
  joinDateLabel,
  friendsCount = 0,
  presenceStatus = 'online',
  myPublishedGames = [],
  onSaveBlurb,
  onNavigateCharacter,
  onNavigateFriends,
  onOpenPublishedGame,
  onOpenStudio,
}) => {
  const isAdminPlayer = isRubix16Admin(profile.username);
  const presenceMeta = getPresenceVisualMeta(presenceStatus);
  const totalPlaceVisits = myPublishedGames.reduce((sum, g) => sum + (g.visits || 0), 0);
  const [activeTab, setActiveTab] = useState<'about' | 'creations'>('about');
  const [avatarMode, setAvatarMode] = useState<'2d' | '3d'>('2d');
  const [isEditingAbout, setIsEditingAbout] = useState(false);
  const [aboutDraft, setAboutDraft] = useState(profile.blurb);
  const [savingAbout, setSavingAbout] = useState(false);

  useEffect(() => {
    setAboutDraft(profile.blurb);
  }, [profile.blurb]);

  const handleAboutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAbout(true);
    try {
      await onSaveBlurb(aboutDraft);
      setIsEditingAbout(false);
    } finally {
      setSavingAbout(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Classic 2016 Profile Header Card */}
      <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.14)] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative self-start sm:self-center shrink-0">
            <R6AvatarImage
              bodyColors={bodyColors}
              mode="headshot"
              sizePx={300}
              sizeClass="w-[118px] h-[118px]"
              alt={`${profile.username} headshot`}
            />
            <span
              title={presenceMeta.label}
              aria-label={`Status: ${presenceMeta.label}`}
              className={`absolute bottom-1.5 right-1.5 w-[22px] h-[22px] rounded-full border-[3px] border-white shadow-xs ${presenceMeta.dotColorClass}`}
            />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-[28px] sm:text-[30px] font-semibold text-[#191919] leading-tight truncate">
                {profile.username}
              </h1>
              {isAdminPlayer && <AdminBadge variant="inline" />}
            </div>
            <div className="mt-1 flex items-center gap-2.5 flex-wrap">
              <span className="text-[13.5px] text-[#757575]">
                @{profile.username}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] border text-[12px] font-semibold ${presenceMeta.badgeBgClass} ${presenceMeta.badgeBorderClass} ${presenceMeta.textColorClass}`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full ${presenceMeta.dotColorClass}`}
                />
                <span>{presenceMeta.label}</span>
              </span>
            </div>

            {/* Classic 2016 Blue-Number Social Counters */}
            <div className="mt-3.5 flex items-center gap-7 sm:gap-9 tabular-nums">
              <button
                type="button"
                onClick={onNavigateFriends}
                className="text-left hover:opacity-80 transition-opacity cursor-pointer"
              >
                <div className="text-[12.5px] text-[#8c8c8c]">Friends</div>
                <div className="text-[20px] font-normal text-[#00a2ff] leading-snug">
                  {friendsCount}
                </div>
              </button>
              <div>
                <div className="text-[12.5px] text-[#8c8c8c]">Followers</div>
                <div className="text-[20px] font-normal text-[#00a2ff] leading-snug">
                  0
                </div>
              </div>
              <div>
                <div className="text-[12.5px] text-[#8c8c8c]">Following</div>
                <div className="text-[20px] font-normal text-[#00a2ff] leading-snug">
                  0
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Classic 2016 Full-Width About / Creations Tab Bar */}
      <div
        role="tablist"
        aria-label="Profile sections"
        className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] grid grid-cols-2 overflow-hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'about'}
          onClick={() => setActiveTab('about')}
          className={`py-3 text-[15px] font-semibold text-center border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'about'
              ? 'text-[#191919] border-[#00a2ff]'
              : 'text-[#606266] border-transparent hover:text-[#191919] hover:bg-[#f8f9fa]'
          }`}
        >
          About
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'creations'}
          onClick={() => setActiveTab('creations')}
          className={`py-3 text-[15px] font-semibold text-center border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'creations'
              ? 'text-[#191919] border-[#00a2ff]'
              : 'text-[#606266] border-transparent hover:text-[#191919] hover:bg-[#f8f9fa]'
          }`}
        >
          Creations
        </button>
      </div>

      {activeTab === 'about' ? (
        <div className="space-y-6 pt-1">
          {/* About Blurb Section */}
          <section aria-labelledby="profile-about-heading">
            <h2
              id="profile-about-heading"
              className="text-[20px] font-light text-[#191919] mb-2"
            >
              About
            </h2>
            <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-5 py-4">
              {isEditingAbout ? (
                <form onSubmit={handleAboutSubmit} className="space-y-3">
                  <label htmlFor="profile-about-textarea" className="sr-only">
                    About description
                  </label>
                  <textarea
                    id="profile-about-textarea"
                    rows={3}
                    maxLength={BLURB_MAX_LENGTH}
                    value={aboutDraft}
                    onChange={(e) => setAboutDraft(e.target.value)}
                    placeholder="Tell other Rubix16 players about yourself..."
                    className="w-full px-3 py-2 text-[14.5px] text-[#393b3d] border border-[#b8b8b8] rounded-[2px] focus:border-[#00a2ff] focus:outline-none resize-none"
                  />
                  <div className="flex items-center justify-between text-[12.5px] text-[#757575]">
                    <span className="tabular-nums">
                      {aboutDraft.length} / {BLURB_MAX_LENGTH}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setAboutDraft(profile.blurb);
                          setIsEditingAbout(false);
                        }}
                        className="px-3.5 py-1 text-[13px] font-semibold text-[#606266] hover:text-[#191919] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingAbout}
                        className="px-4 py-1 bg-[#02b757] hover:bg-[#00a250] disabled:opacity-65 text-white text-[13px] font-semibold rounded-[2px] cursor-pointer whitespace-nowrap"
                      >
                        {savingAbout ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <p className="text-[14.5px] text-[#393b3d] min-h-[28px] whitespace-pre-wrap break-words">
                  {profile.blurb || (
                    <span className="text-[#8c8c8c]">
                      No description added yet.
                    </span>
                  )}
                </p>
              )}

              <div className="mt-4 pt-3 border-t border-[#ececec] flex items-center justify-between text-[12.5px]">
                <span className="text-[#8c8c8c]">Joined {joinDateLabel}</span>
                {!isEditingAbout && (
                  <button
                    type="button"
                    onClick={() => setIsEditingAbout(true)}
                    className="text-[#00a2ff] hover:underline cursor-pointer"
                  >
                    Edit About
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Currently Wearing — Authentic 2016 White Left + Muted Slate-Blue Right Split */}
          <section aria-labelledby="profile-wearing-heading">
            <h2
              id="profile-wearing-heading"
              className="text-[20px] font-light text-[#191919] mb-2"
            >
              Currently Wearing
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.14)] overflow-hidden bg-white">
              {/* Left Half: White Full-Body Avatar Stage with Classic 2D Mode & 3D Mode Buttons */}
              <div className="relative bg-white min-h-[340px] sm:min-h-[370px] flex items-center justify-center border-b md:border-b-0 md:border-r border-[#e0e0e0]">
                {/* Top-Right Classic 2016 2D / 3D Mode Buttons */}
                <div
                  role="group"
                  aria-label="Avatar view mode"
                  className="absolute top-3 right-3 z-10 inline-flex items-center gap-1"
                >
                  <button
                    type="button"
                    onClick={() => setAvatarMode('2d')}
                    aria-pressed={avatarMode === '2d'}
                    className={`px-3 py-1 text-[12.5px] font-semibold rounded-[3px] border transition-colors cursor-pointer whitespace-nowrap ${
                      avatarMode === '2d'
                        ? 'bg-[#00a2ff] text-white border-[#0091e6]'
                        : 'bg-white text-[#393b3d] border-[#c4c8cc] hover:bg-[#f2f4f5]'
                    }`}
                  >
                    2D Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarMode('3d')}
                    aria-pressed={avatarMode === '3d'}
                    className={`px-3 py-1 text-[12.5px] font-semibold rounded-[3px] border transition-colors cursor-pointer whitespace-nowrap ${
                      avatarMode === '3d'
                        ? 'bg-[#00a2ff] text-white border-[#0091e6]'
                        : 'bg-white text-[#393b3d] border-[#c4c8cc] hover:bg-[#f2f4f5]'
                    }`}
                  >
                    3D Mode
                  </button>
                </div>

                {avatarMode === '3d' ? (
                  <div className="w-full h-[340px] sm:h-[370px]">
                    <R6ProfileViewer3D bodyColors={bodyColors} />
                  </div>
                ) : (
                  <div className="p-6 flex items-center justify-center w-full h-full">
                    <R6AvatarImage
                      bodyColors={bodyColors}
                      mode="fullbody"
                      sizePx={360}
                      sizeClass="w-[260px] h-[260px] sm:w-[295px] sm:h-[295px]"
                      rounded={false}
                      className="border-0 shadow-none"
                      alt={`${profile.username} full-body 2D R6 avatar`}
                    />
                  </div>
                )}
              </div>

              {/* Right Half: Classic 2016 Slate-Blue Currently Wearing Panel (#4d7090) */}
              <div className="bg-[#4d7090] p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3.5">
                    <span className="text-[13.5px] font-semibold text-white/95">
                      Body Colors
                    </span>
                    <button
                      type="button"
                      onClick={onNavigateCharacter}
                      className="text-[12.5px] font-semibold text-[#cbe9ff] hover:text-white hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Customize in Character
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {BODY_PART_LABELS.map((part) => {
                      const hex = bodyColors[part.key];
                      const colorName = getBrickColorName(hex);
                      return (
                        <button
                          key={part.key}
                          type="button"
                          onClick={onNavigateCharacter}
                          className="bg-white rounded-[3px] p-2.5 text-left shadow-xs hover:ring-2 hover:ring-[#8fd3ff] transition-shadow cursor-pointer"
                        >
                          <div
                            className="w-full h-[64px] rounded-[2px] border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                          <div className="mt-2 text-[13px] font-semibold text-[#191919] truncate">
                            {part.label}
                          </div>
                          <div className="text-[11.5px] text-[#757575] truncate">
                            {colorName}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-white/15 flex items-center justify-between text-[12.5px] text-white/85">
                  <span>Classic R6 Body Rig</span>
                  <button
                    type="button"
                    onClick={onNavigateCharacter}
                    className="px-3 py-1 bg-white/15 hover:bg-white/25 text-white font-semibold rounded-[2px] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Change Colors
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Classic 2016 Rubix16 Badges (Administrator Badge assigned to Rubix16) */}
          {isAdminPlayer && (
            <section aria-labelledby="profile-badges-heading">
              <h2
                id="profile-badges-heading"
                className="text-[20px] font-light text-[#191919] mb-2"
              >
                Rubix16 Badges
              </h2>
              <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3.5">
                  <AdminBadge variant="card" />
                </div>
              </div>
            </section>
          )}

          {/* Classic 2016 Statistics Card */}
          <section aria-labelledby="profile-stats-heading">
            <h2
              id="profile-stats-heading"
              className="text-[20px] font-light text-[#191919] mb-2"
            >
              Statistics
            </h2>
            <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center tabular-nums">
              <div>
                <div className="text-[12.5px] text-[#8c8c8c]">Join Date</div>
                <div className="mt-1 text-[16px] font-semibold text-[#191919]">
                  {joinDateLabel}
                </div>
              </div>
              <div>
                <div className="text-[12.5px] text-[#8c8c8c]">Place Visits</div>
                <div className="mt-1 text-[16px] font-semibold text-[#191919]">
                  {totalPlaceVisits.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[12.5px] text-[#8c8c8c]">Bricks Balance</div>
                <div className="mt-1 text-[16px] font-semibold text-[#02b757]">
                  {profile.robux.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[12.5px] text-[#8c8c8c]">Classic Tix</div>
                <div className="mt-1 text-[16px] font-semibold text-[#d48b17]">
                  {profile.tix.toLocaleString()}
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* Creations Tab */
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[20px] font-light text-[#191919]">
              {profile.username}&apos;s Creations ({myPublishedGames.length})
            </h2>
            {onOpenStudio && (
              <button
                type="button"
                onClick={onOpenStudio}
                className="px-4 py-1.5 bg-[#02b757] hover:bg-[#00a250] text-white text-[13px] font-semibold rounded-[3px] cursor-pointer whitespace-nowrap"
              >
                Create in Studio
              </button>
            )}
          </div>

          {myPublishedGames.length > 0 ? (
            <div className="flex flex-wrap gap-4">
              {myPublishedGames.map((game) => (
                <PublishedGameCard
                  key={game.id}
                  game={game}
                  onOpenDetail={() => onOpenPublishedGame?.(game)}
                />
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] px-6 py-10 text-center">
              <p className="text-[14.5px] text-[#606266]">
                No published Rubix16 places yet.
              </p>
              {onOpenStudio && (
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="mt-3 px-4 py-1.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13.5px] font-semibold rounded-[3px] cursor-pointer"
                >
                  Open Rubix16 Studio
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
