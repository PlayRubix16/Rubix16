import React, { useState } from 'react';
import { Check, Download, RotateCcw } from 'lucide-react';
import type { BodyColors, BodyPartKey } from '../types/account';
import {
  BODY_PART_LABELS,
  CLASSIC_NOOB_COLORS,
  getBrickColorName,
  ROBLOX_BRICK_COLORS,
} from '../lib/avatars';
import { renderR6Thumbnail } from '../lib/r6Thumbnailer';
import { R6AvatarImage } from './R6AvatarImage';
import { R6ProfileViewer3D } from './R6ProfileViewer3D';

type PartTarget = 'all' | BodyPartKey;

interface CharacterEditorProps {
  username: string;
  bodyColors: BodyColors;
  isSaving: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  onUpdateBodyColors: (nextColors: BodyColors) => Promise<void>;
  onBackToProfile: () => void;
}

export const CharacterEditor: React.FC<CharacterEditorProps> = ({
  username,
  bodyColors,
  isSaving,
  statusMessage,
  errorMessage,
  onUpdateBodyColors,
  onBackToProfile,
}) => {
  const [selectedPart, setSelectedPart] = useState<PartTarget>('torso');
  const [previewMode, setPreviewMode] = useState<'2d' | '3d'>('2d');

  const activeHex =
    selectedPart === 'all' ? null : bodyColors[selectedPart].toUpperCase();

  const selectedPartLabel =
    selectedPart === 'all'
      ? 'All Body Parts'
      : BODY_PART_LABELS.find((p) => p.key === selectedPart)?.label || 'Torso';

  const handlePickBrickColor = async (hex: string) => {
    const upper = hex.toUpperCase();
    const nextColors: BodyColors =
      selectedPart === 'all'
        ? {
            head: upper,
            torso: upper,
            leftArm: upper,
            rightArm: upper,
            leftLeg: upper,
            rightLeg: upper,
          }
        : {
            ...bodyColors,
            [selectedPart]: upper,
          };

    await onUpdateBodyColors(nextColors);
  };

  const handleResetNoob = async () => {
    await onUpdateBodyColors({ ...CLASSIC_NOOB_COLORS });
  };

  const handleDownloadHeadshot = () => {
    const dataUrl = renderR6Thumbnail(bodyColors, 'headshot', 420);
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `rubix16-${username.toLowerCase()}-headshot.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isPartSelected = (part: BodyPartKey) =>
    selectedPart === 'all' || selectedPart === part;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-light text-[#191919]">
          Character Customizer
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={handleResetNoob}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white hover:bg-[#f2f4f5] disabled:opacity-60 text-[#393b3d] border border-[#c4c8cc] text-[13.5px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Classic Noob</span>
          </button>
          <button
            type="button"
            onClick={onBackToProfile}
            className="px-4 py-1.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13.5px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap"
          >
            View Profile
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Live 2D / 3D R6 Avatar Preview & Headshot Card */}
        <div className="lg:col-span-5 bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[17px] font-semibold text-[#191919]">
              Avatar Preview
            </h2>
            <div
              role="group"
              aria-label="Character preview mode"
              className="inline-flex items-center gap-1"
            >
              <button
                type="button"
                onClick={() => setPreviewMode('2d')}
                aria-pressed={previewMode === '2d'}
                className={`px-2.5 py-1 text-[12px] font-semibold rounded-[3px] border transition-colors cursor-pointer whitespace-nowrap ${
                  previewMode === '2d'
                    ? 'bg-[#00a2ff] text-white border-[#0091e6]'
                    : 'bg-white text-[#393b3d] border-[#c4c8cc] hover:bg-[#f2f4f5]'
                }`}
              >
                2D Mode
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('3d')}
                aria-pressed={previewMode === '3d'}
                className={`px-2.5 py-1 text-[12px] font-semibold rounded-[3px] border transition-colors cursor-pointer whitespace-nowrap ${
                  previewMode === '3d'
                    ? 'bg-[#00a2ff] text-white border-[#0091e6]'
                    : 'bg-white text-[#393b3d] border-[#c4c8cc] hover:bg-[#f2f4f5]'
                }`}
              >
                3D Mode
              </button>
            </div>
          </div>

          <div className="w-full aspect-square bg-white border border-[#e0e0e0] rounded-[2px] overflow-hidden flex items-center justify-center">
            {previewMode === '3d' ? (
              <R6ProfileViewer3D bodyColors={bodyColors} />
            ) : (
              <R6AvatarImage
                bodyColors={bodyColors}
                mode="fullbody"
                sizePx={360}
                sizeClass="w-full h-full"
                rounded={false}
                className="border-0 shadow-none"
                alt={`${username} custom R6 full-body preview`}
              />
            )}
          </div>

          {/* Live Circular Headshot Sync Preview + Download */}
          <div className="mt-4 pt-4 border-t border-[#ececec] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <R6AvatarImage
                bodyColors={bodyColors}
                mode="headshot"
                sizePx={160}
                sizeClass="w-[54px] h-[54px]"
                alt={`${username} circular headshot preview`}
              />
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-[#191919] truncate">
                  Headshot Thumbnail
                </div>
                <div className="text-[12px] text-[#757575]">
                  {isSaving ? 'Saving colors...' : 'Auto-synced to Home & Profile'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadHeadshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#02b757] hover:bg-[#00a250] text-white text-[12.5px] font-semibold rounded-[3px] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save PNG</span>
            </button>
          </div>
        </div>

        {/* Right Column: Classic 2016 Body Part Selector + Roblox BrickColor Grid */}
        <div className="lg:col-span-7 bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.12)] p-5 space-y-5">
          <div>
            <h2 className="text-[17px] font-semibold text-[#191919]">
              Body Colors
            </h2>
            <p className="text-[13.5px] text-[#606266] mt-0.5">
              Click any body part on your R6 figure below, then pick a classic BrickColor swatch.
            </p>
          </div>

          {/* Interactive Classic 2016 Clickable R6 Body Part Diagram + Quick Part Buttons */}
          <div className="flex flex-col sm:flex-row items-center gap-6 bg-[#f7f8fa] border border-[#e3e6e8] rounded-[3px] p-5">
            {/* Clickable Blocky R6 Figure */}
            <div
              className="flex flex-col items-center select-none shrink-0"
              aria-label="Interactive body part selector"
            >
              {/* Head */}
              <button
                type="button"
                onClick={() => setSelectedPart('head')}
                title={`Head (${getBrickColorName(bodyColors.head)})`}
                aria-label="Select Head"
                aria-pressed={selectedPart === 'head'}
                className={`w-[46px] h-[44px] rounded-[7px] border-2 transition-transform hover:scale-105 cursor-pointer ${
                  isPartSelected('head')
                    ? 'border-[#00a2ff] ring-2 ring-[#00a2ff]/35'
                    : 'border-black/25'
                }`}
                style={{ backgroundColor: bodyColors.head }}
              />

              {/* Right Arm (viewer left) + Torso + Left Arm (viewer right) */}
              <div className="flex items-start gap-1.5 mt-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedPart('rightArm')}
                  title={`Right Arm (${getBrickColorName(bodyColors.rightArm)})`}
                  aria-label="Select Right Arm"
                  aria-pressed={selectedPart === 'rightArm'}
                  className={`w-[30px] h-[72px] rounded-[3px] border-2 transition-transform hover:scale-105 cursor-pointer ${
                    isPartSelected('rightArm')
                      ? 'border-[#00a2ff] ring-2 ring-[#00a2ff]/35'
                      : 'border-black/25'
                  }`}
                  style={{ backgroundColor: bodyColors.rightArm }}
                />

                <button
                  type="button"
                  onClick={() => setSelectedPart('torso')}
                  title={`Torso (${getBrickColorName(bodyColors.torso)})`}
                  aria-label="Select Torso"
                  aria-pressed={selectedPart === 'torso'}
                  className={`w-[68px] h-[72px] rounded-[3px] border-2 transition-transform hover:scale-105 cursor-pointer ${
                    isPartSelected('torso')
                      ? 'border-[#00a2ff] ring-2 ring-[#00a2ff]/35'
                      : 'border-black/25'
                  }`}
                  style={{ backgroundColor: bodyColors.torso }}
                />

                <button
                  type="button"
                  onClick={() => setSelectedPart('leftArm')}
                  title={`Left Arm (${getBrickColorName(bodyColors.leftArm)})`}
                  aria-label="Select Left Arm"
                  aria-pressed={selectedPart === 'leftArm'}
                  className={`w-[30px] h-[72px] rounded-[3px] border-2 transition-transform hover:scale-105 cursor-pointer ${
                    isPartSelected('leftArm')
                      ? 'border-[#00a2ff] ring-2 ring-[#00a2ff]/35'
                      : 'border-black/25'
                  }`}
                  style={{ backgroundColor: bodyColors.leftArm }}
                />
              </div>

              {/* Right Leg (viewer left) + Left Leg (viewer right) */}
              <div className="flex items-start gap-1.5 mt-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedPart('rightLeg')}
                  title={`Right Leg (${getBrickColorName(bodyColors.rightLeg)})`}
                  aria-label="Select Right Leg"
                  aria-pressed={selectedPart === 'rightLeg'}
                  className={`w-[31px] h-[74px] rounded-[3px] border-2 transition-transform hover:scale-105 cursor-pointer ${
                    isPartSelected('rightLeg')
                      ? 'border-[#00a2ff] ring-2 ring-[#00a2ff]/35'
                      : 'border-black/25'
                  }`}
                  style={{ backgroundColor: bodyColors.rightLeg }}
                />
                <button
                  type="button"
                  onClick={() => setSelectedPart('leftLeg')}
                  title={`Left Leg (${getBrickColorName(bodyColors.leftLeg)})`}
                  aria-label="Select Left Leg"
                  aria-pressed={selectedPart === 'leftLeg'}
                  className={`w-[31px] h-[74px] rounded-[3px] border-2 transition-transform hover:scale-105 cursor-pointer ${
                    isPartSelected('leftLeg')
                      ? 'border-[#00a2ff] ring-2 ring-[#00a2ff]/35'
                      : 'border-black/25'
                  }`}
                  style={{ backgroundColor: bodyColors.leftLeg }}
                />
              </div>
            </div>

            {/* Part Buttons List */}
            <div className="flex-1 w-full">
              <div className="text-[12.5px] font-semibold text-[#606266] mb-2">
                Selected Part: <span className="text-[#0074bd]">{selectedPartLabel}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPart('all')}
                  className={`px-3 py-1.5 text-[13px] font-semibold rounded-[3px] border text-left transition-colors cursor-pointer ${
                    selectedPart === 'all'
                      ? 'bg-[#00a2ff] text-white border-[#0091e6]'
                      : 'bg-white text-[#393b3d] border-[#cfd4d8] hover:border-[#9ea5ab]'
                  }`}
                >
                  All Parts
                </button>
                {BODY_PART_LABELS.map((part) => {
                  const isActive = selectedPart === part.key;
                  return (
                    <button
                      key={part.key}
                      type="button"
                      onClick={() => setSelectedPart(part.key)}
                      className={`px-3 py-1.5 text-[13px] font-semibold rounded-[3px] border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#00a2ff] text-white border-[#0091e6]'
                          : 'bg-white text-[#393b3d] border-[#cfd4d8] hover:border-[#9ea5ab]'
                      }`}
                    >
                      <span className="truncate">{part.label}</span>
                      <span
                        className="w-3.5 h-3.5 rounded-[2px] border border-black/25 shrink-0"
                        style={{ backgroundColor: bodyColors[part.key] }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Authentic 2016 Roblox BrickColor Swatch Grid */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[14px] font-semibold text-[#393b3d]">
                Pick a BrickColor for {selectedPartLabel}
              </span>
              {activeHex && (
                <span className="text-[12.5px] text-[#757575]">
                  Current: {getBrickColorName(activeHex)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-9 gap-2">
              {ROBLOX_BRICK_COLORS.map((swatch) => {
                const isSelectedSwatch = activeHex === swatch.hex.toUpperCase();
                const isDark =
                  swatch.hex === '#111111' ||
                  swatch.hex === '#1B2A35' ||
                  swatch.hex === '#002060' ||
                  swatch.hex === '#27462D' ||
                  swatch.hex === '#694028' ||
                  swatch.hex === '#750000' ||
                  swatch.hex === '#6B327C';

                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    disabled={isSaving}
                    onClick={() => handlePickBrickColor(swatch.hex)}
                    title={`${swatch.name} (${swatch.hex})`}
                    aria-label={`Set ${selectedPartLabel} to ${swatch.name}`}
                    className={`aspect-square w-full rounded-[3px] border flex items-center justify-center transition-transform hover:scale-105 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0074bd] ${
                      isSelectedSwatch
                        ? 'border-[#0074bd] ring-2 ring-[#00a2ff]'
                        : 'border-black/20'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {isSelectedSwatch && (
                      <Check
                        className={`w-4 h-4 stroke-[3] ${
                          isDark ? 'text-white' : 'text-[#191919]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {statusMessage && (
              <p className="mt-3 text-[13px] text-[#028a42]">{statusMessage}</p>
            )}
            {errorMessage && (
              <p role="alert" className="mt-3 text-[13px] text-[#d82828]">
                {errorMessage}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
