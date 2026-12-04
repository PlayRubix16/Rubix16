import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  FolderOpen,
  Layers,
  Maximize2,
  MousePointer2,
  Move,
  Palette,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getBrickColorName, ROBLOX_BRICK_COLORS } from '../lib/avatars';
import {
  createClassicSkyTexture,
  createSpawnLocationTexture,
} from '../lib/baseplateAssets';
import { detectSoftwareGl } from '../lib/r6Thumbnailer';
import {
  createTintableStudTextures,
  cropAndCompressImageSource,
  generateGameId,
  processUploadedGameImage,
  resolveEditableStudioBricks,
  sanitizeStudioBricks,
} from '../lib/studioAssets';
import type { UserProfile } from '../types/account';
import {
  DEFAULT_STUDIO_BASEPLATE,
  GAME_DESCRIPTION_MAX_LENGTH,
  GAME_TITLE_MAX_LENGTH,
  ICON_MAX_DATA_URL_LENGTH,
  STUDIO_BASEPLATE_ID,
  STUDIO_MAX_BRICKS,
  THUMBNAIL_MAX_DATA_URL_LENGTH,
  type PublishedGameRecord,
  type StudioBrick,
} from '../types/studio';

interface StudioEditorProps {
  profile: UserProfile;
  myPublishedGames: PublishedGameRecord[];
  initialGame?: PublishedGameRecord | null;
  onPlayTest: (title: string, bricks: StudioBrick[], customBaseplate: boolean) => void;
  onPublished: (game: PublishedGameRecord) => void;
  onBackToGames: () => void;
}

type StudioTool = 'select' | 'move' | 'scale';

interface BrickMeshBundle {
  mesh: THREE.Mesh;
  sideMat: THREE.MeshStandardMaterial;
  topMat: THREE.MeshStandardMaterial;
  topColorTex: THREE.Texture;
  topBumpTex: THREE.Texture;
}

const SPAWN_HALF = 3.0;
const SPAWN_TOP_Y = 1.0;

function snapValue(v: number, step: number): number {
  if (step <= 0) return Math.round(v * 100) / 100;
  return Math.round(v / step) * step;
}

function clampStudSize(v: number, max = 512): number {
  return THREE.MathUtils.clamp(Math.round(v * 100) / 100, 0.5, max);
}

function clampCoord(v: number, min: number, max: number): number {
  return THREE.MathUtils.clamp(Math.round(v * 100) / 100, min, max);
}

export const StudioEditor: React.FC<StudioEditorProps> = ({
  profile,
  myPublishedGames,
  initialGame = null,
  onPlayTest,
  onPublished,
  onBackToGames,
}) => {
  const [editingGameId, setEditingGameId] = useState<string | null>(initialGame?.id ?? null);
  const [title, setTitle] = useState<string>(
    initialGame?.title ?? `${profile.username}'s Place`
  );
  const [description, setDescription] = useState<string>(initialGame?.description ?? '');
  const [iconDataUrl, setIconDataUrl] = useState<string>(initialGame?.iconDataUrl ?? '');
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string>(
    initialGame?.thumbnailDataUrl ?? ''
  );
  const [bricks, setBricks] = useState<StudioBrick[]>(() =>
    resolveEditableStudioBricks(initialGame)
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tool, setTool] = useState<StudioTool>('move');
  const [snapStuds, setSnapStuds] = useState<0.5 | 1 | 2>(1);
  const [activeColor, setActiveColor] = useState<string>('#C4281C'); // Bright red classic brick default
  const [colorPopoverOpen, setColorPopoverOpen] = useState(false);
  const [placesMenuOpen, setPlacesMenuOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const colorPopoverRef = useRef<HTMLDivElement | null>(null);
  const placesMenuRef = useRef<HTMLDivElement | null>(null);

  // Refs bridging React state into the Three.js scene without re-creating the WebGL context
  const bricksRef = useRef<StudioBrick[]>(bricks);
  const selectedIdRef = useRef<string | null>(selectedId);
  const toolRef = useRef<StudioTool>(tool);
  const snapStudsRef = useRef<number>(snapStuds);

  const sceneApiRef = useRef<{
    syncBricks: (nextBricks: StudioBrick[], nextSelectedId: string | null) => void;
    syncTool: (nextTool: StudioTool, nextSnap: number, nextSelectedId: string | null) => void;
    captureViewport: (kind: 'icon' | 'thumbnail') => string;
    getFocusPoint: () => THREE.Vector3;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    bricksRef.current = bricks;
    sceneApiRef.current?.syncBricks(bricks, selectedId);
  }, [bricks, selectedId]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
    toolRef.current = tool;
    snapStudsRef.current = snapStuds;
    sceneApiRef.current?.syncTool(tool, snapStuds, selectedId);
  }, [tool, snapStuds, selectedId]);

  // Sync if user clicked "Edit in Studio" on a different published game from GamesSection
  const lastInitialIdRef = useRef<string | null>(initialGame?.id ?? null);
  useEffect(() => {
    const nextId = initialGame?.id ?? null;
    if (nextId !== lastInitialIdRef.current) {
      lastInitialIdRef.current = nextId;
      if (initialGame) {
        setEditingGameId(initialGame.id);
        setTitle(initialGame.title);
        setDescription(initialGame.description);
        setIconDataUrl(initialGame.iconDataUrl);
        setThumbnailDataUrl(initialGame.thumbnailDataUrl);
        setBricks(resolveEditableStudioBricks(initialGame));
        setSelectedId(null);
        setStudioNotice(`Loaded "${initialGame.title}" in Studio.`);
      }
    }
  }, [initialGame]);

  // Close popovers on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (colorPopoverRef.current && !colorPopoverRef.current.contains(e.target as Node)) {
        setColorPopoverOpen(false);
      }
      if (placesMenuRef.current && !placesMenuRef.current.contains(e.target as Node)) {
        setPlacesMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selectedBrick = useMemo(
    () => bricks.find((b) => b.id === selectedId) ?? null,
    [bricks, selectedId]
  );
  const baseplateBrick = useMemo(
    () => bricks.find((b) => b.id === STUDIO_BASEPLATE_ID) ?? null,
    [bricks]
  );
  const isBaseplateSelected = selectedBrick?.id === STUDIO_BASEPLATE_ID;

  const flashNotice = useCallback((msg: string) => {
    setStudioNotice(msg);
    window.setTimeout(() => {
      setStudioNotice((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Spawn a classic studded Roblox brick cleanly in view
  const handleSpawnBrick = useCallback(
    (preset: 'brick' | 'block' | 'plate' = 'brick') => {
      if (bricksRef.current.length >= STUDIO_MAX_BRICKS) {
        flashNotice(`Maximum of ${STUDIO_MAX_BRICKS} bricks reached.`);
        return;
      }

      const dims =
        preset === 'block'
          ? { sx: 4, sy: 4, sz: 4 }
          : preset === 'plate'
            ? { sx: 8, sy: 1, sz: 8 }
            : { sx: 4, sy: 1, sz: 2 };

      const focus = sceneApiRef.current?.getFocusPoint() ?? new THREE.Vector3(0, 0, -8);
      const step = snapStudsRef.current;

      // Default spawn slightly offset from the SpawnLocation pad if focus is right on (0,0)
      let spawnX = snapValue(focus.x, step);
      let spawnZ = snapValue(focus.z, step);
      if (Math.abs(spawnX) < SPAWN_HALF + 2 && Math.abs(spawnZ) < SPAWN_HALF + 2) {
        spawnX = 0;
        spawnZ = -8;
      }
      spawnX = clampCoord(spawnX, -220, 220);
      spawnZ = clampCoord(spawnZ, -220, 220);

      // Stack cleanly on top of the Baseplate or any existing brick occupying this spot
      let topY: number | null = null;
      for (const b of bricksRef.current) {
        const overlapX = Math.abs(b.x - spawnX) < (b.sx + dims.sx) * 0.48;
        const overlapZ = Math.abs(b.z - spawnZ) < (b.sz + dims.sz) * 0.48;
        if (overlapX && overlapZ) {
          const surface = b.y + b.sy / 2;
          topY = topY === null ? surface : Math.max(topY, surface);
        }
      }
      const resolvedTopY = topY ?? 0;

      const newBrick: StudioBrick = {
        id: `brick_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        x: spawnX,
        y: clampCoord(resolvedTopY + dims.sy / 2, -60, 240),
        z: spawnZ,
        sx: dims.sx,
        sy: dims.sy,
        sz: dims.sz,
        color: activeColor,
      };

      setBricks((prev) => [...prev, newBrick]);
      setSelectedId(newBrick.id);
      if (toolRef.current === 'select') {
        setTool('move');
      }
    },
    [activeColor, flashNotice]
  );

  const handleDuplicateSelected = useCallback(() => {
    const current = bricksRef.current.find((b) => b.id === selectedIdRef.current);
    if (!current) return;
    if (bricksRef.current.length >= STUDIO_MAX_BRICKS) {
      flashNotice(`Maximum of ${STUDIO_MAX_BRICKS} bricks reached.`);
      return;
    }

    const dup: StudioBrick = {
      ...current,
      id: `brick_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      y: clampCoord(current.y + current.sy, 0.25, 240),
    };
    setBricks((prev) => [...prev, dup]);
    setSelectedId(dup.id);
  }, [flashNotice]);

  const handleDeleteSelected = useCallback(() => {
    const targetId = selectedIdRef.current;
    if (!targetId) return;
    setBricks((prev) => prev.filter((b) => b.id !== targetId));
    setSelectedId(null);
  }, []);

  const handleApplyColor = useCallback((hex: string) => {
    const upper = hex.toUpperCase();
    setActiveColor(upper);
    const targetId = selectedIdRef.current;
    if (targetId) {
      setBricks((prev) =>
        prev.map((b) => (b.id === targetId ? { ...b, color: upper } : b))
      );
    }
  }, []);

  const handleSelectOrRestoreBaseplate = useCallback(() => {
    const existingBp = bricksRef.current.find((b) => b.id === STUDIO_BASEPLATE_ID);
    if (existingBp) {
      setSelectedId(STUDIO_BASEPLATE_ID);
      setActiveColor(existingBp.color);
      setInspectorOpen(true);
      return;
    }
    if (bricksRef.current.length >= STUDIO_MAX_BRICKS) {
      flashNotice(`Maximum of ${STUDIO_MAX_BRICKS} parts reached. Delete a part first.`);
      return;
    }
    const freshBp: StudioBrick = { ...DEFAULT_STUDIO_BASEPLATE };
    setBricks((prev) => [freshBp, ...prev]);
    setSelectedId(STUDIO_BASEPLATE_ID);
    setActiveColor(freshBp.color);
    setInspectorOpen(true);
    flashNotice('Restored classic Baseplate.');
  }, [flashNotice]);

  const handleResetBaseplate = useCallback(() => {
    setBricks((prev) => {
      const hasBp = prev.some((b) => b.id === STUDIO_BASEPLATE_ID);
      if (hasBp) {
        return prev.map((b) =>
          b.id === STUDIO_BASEPLATE_ID ? { ...DEFAULT_STUDIO_BASEPLATE } : b
        );
      }
      return [{ ...DEFAULT_STUDIO_BASEPLATE }, ...prev].slice(0, STUDIO_MAX_BRICKS);
    });
    setSelectedId(STUDIO_BASEPLATE_ID);
    setActiveColor(DEFAULT_STUDIO_BASEPLATE.color);
    flashNotice('Reset Baseplate to classic 256×4×256 Dark Stone Grey.');
  }, [flashNotice]);

  const handleUpdateSelectedField = useCallback(
    (field: 'x' | 'y' | 'z' | 'sx' | 'sy' | 'sz', rawValue: number) => {
      if (!Number.isFinite(rawValue)) return;
      const targetId = selectedIdRef.current;
      if (!targetId) return;
      setBricks((prev) =>
        prev.map((b) => {
          if (b.id !== targetId) return b;
          const isBp = b.id === STUDIO_BASEPLATE_ID;
          if (field === 'sx' || field === 'sy' || field === 'sz') {
            const maxDim = field === 'sy' ? 256 : 512;
            const nextSize = clampStudSize(rawValue, maxDim);
            if (field === 'sy') {
              if (isBp) {
                // Keep Baseplate top surface anchored so thickening grows downward
                const top = b.y + b.sy / 2;
                return {
                  ...b,
                  sy: nextSize,
                  y: clampCoord(top - nextSize / 2, -64, 256),
                };
              }
              // Keep regular brick bottom anchored when height changes
              const bottom = b.y - b.sy / 2;
              return {
                ...b,
                sy: nextSize,
                y: clampCoord(bottom + nextSize / 2, -64, 256),
              };
            }
            return { ...b, [field]: nextSize };
          }
          if (field === 'y') {
            return { ...b, y: clampCoord(rawValue, -64, 256) };
          }
          return { ...b, [field]: clampCoord(rawValue, -256, 256) };
        })
      );
    },
    []
  );

  const handleStepSelectedField = useCallback(
    (field: 'x' | 'y' | 'z' | 'sx' | 'sy' | 'sz', delta: number) => {
      const current = bricksRef.current.find((b) => b.id === selectedIdRef.current);
      if (!current) return;
      handleUpdateSelectedField(field, current[field] + delta);
    },
    [handleUpdateSelectedField]
  );

  const handleNewBlankPlace = () => {
    setEditingGameId(null);
    setTitle(`${profile.username}'s Place`);
    setDescription('');
    setIconDataUrl('');
    setThumbnailDataUrl('');
    setBricks([{ ...DEFAULT_STUDIO_BASEPLATE }]);
    setSelectedId(null);
    setPlacesMenuOpen(false);
    flashNotice('Started a fresh Baseplate place.');
  };

  const handleLoadExistingPlace = (game: PublishedGameRecord) => {
    setEditingGameId(game.id);
    setTitle(game.title);
    setDescription(game.description);
    setIconDataUrl(game.iconDataUrl);
    setThumbnailDataUrl(game.thumbnailDataUrl);
    setBricks(resolveEditableStudioBricks(game));
    setSelectedId(null);
    setPlacesMenuOpen(false);
    flashNotice(`Loaded "${game.title}" into Studio.`);
  };

  const handleOpenPublishModal = () => {
    setPublishError(null);
    setUploadError(null);
    // Auto-capture crisp 1:1 icon & 16:9 thumbnail from the current Studio viewport if empty
    if (!iconDataUrl && sceneApiRef.current) {
      const capturedIcon = sceneApiRef.current.captureViewport('icon');
      if (capturedIcon) setIconDataUrl(capturedIcon);
    }
    if (!thumbnailDataUrl && sceneApiRef.current) {
      const capturedThumb = sceneApiRef.current.captureViewport('thumbnail');
      if (capturedThumb) setThumbnailDataUrl(capturedThumb);
    }
    setPublishModalOpen(true);
  };

  const handleCaptureImage = (kind: 'icon' | 'thumbnail') => {
    setUploadError(null);
    const dataUrl = sceneApiRef.current?.captureViewport(kind) ?? '';
    if (!dataUrl) {
      setUploadError('Could not capture the 3D viewport.');
      return;
    }
    if (kind === 'icon') {
      setIconDataUrl(dataUrl);
    } else {
      setThumbnailDataUrl(dataUrl);
    }
  };

  const handleUploadImageFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'icon' | 'thumbnail'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      const processed = await processUploadedGameImage(file, kind);
      if (kind === 'icon') {
        setIconDataUrl(processed);
      } else {
        setThumbnailDataUrl(processed);
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Could not process the selected image.'
      );
    }
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim().slice(0, GAME_TITLE_MAX_LENGTH);
    const cleanDesc = description.trim().slice(0, GAME_DESCRIPTION_MAX_LENGTH);

    if (!cleanTitle) {
      setPublishError('Please enter a game title.');
      return;
    }

    const finalIcon = iconDataUrl || sceneApiRef.current?.captureViewport('icon') || '';
    const finalThumb =
      thumbnailDataUrl || sceneApiRef.current?.captureViewport('thumbnail') || '';

    if (!finalIcon || !finalThumb) {
      setPublishError('Please capture or upload both a Main Page Icon and a Thumbnail.');
      return;
    }
    if (finalIcon.length > ICON_MAX_DATA_URL_LENGTH + 5000) {
      setPublishError('Main Page Icon is too large. Please capture or choose a smaller image.');
      return;
    }
    if (finalThumb.length > THUMBNAIL_MAX_DATA_URL_LENGTH + 5000) {
      setPublishError('Thumbnail is too large. Please capture or choose a smaller image.');
      return;
    }

    const cleanBricks = sanitizeStudioBricks(bricksRef.current);
    const existing = editingGameId
      ? myPublishedGames.find((g) => g.id === editingGameId) ?? null
      : null;
    const gameId = existing ? existing.id : generateGameId();
    const docPath = `games/${gameId}`;

    setPublishing(true);
    setPublishError(null);

    try {
      if (existing) {
        await updateDoc(doc(db, 'games', gameId), {
          title: cleanTitle,
          description: cleanDesc,
          iconDataUrl: finalIcon,
          thumbnailDataUrl: finalThumb,
          bricks: cleanBricks,
          customBaseplate: true,
          isPublished: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'games', gameId), {
          id: gameId,
          creatorUid: profile.uid,
          creatorUsername: profile.username,
          title: cleanTitle,
          description: cleanDesc,
          iconDataUrl: finalIcon,
          thumbnailDataUrl: finalThumb,
          bricks: cleanBricks,
          customBaseplate: true,
          isPublished: true,
          visits: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setEditingGameId(gameId);
      setIconDataUrl(finalIcon);
      setThumbnailDataUrl(finalThumb);
      setPublishModalOpen(false);

      const publishedRecord: PublishedGameRecord = {
        id: gameId,
        creatorUid: profile.uid,
        creatorUsername: profile.username,
        title: cleanTitle,
        description: cleanDesc,
        iconDataUrl: finalIcon,
        thumbnailDataUrl: finalThumb,
        bricks: cleanBricks,
        customBaseplate: true,
        isPublished: true,
        visits: existing ? existing.visits : 0,
        createdAt: existing ? existing.createdAt : null,
        updatedAt: null,
      };
      onPublished(publishedRecord);
    } catch (err) {
      setPublishError('Could not publish your game. Please try again.');
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        docPath
      );
    } finally {
      setPublishing(false);
    }
  };

  // Keyboard shortcuts for Studio tools
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (publishModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === '1') {
        setTool('select');
      } else if (e.key === '2') {
        setTool('move');
      } else if (e.key === '3') {
        setTool('scale');
      } else if (e.key === 'Escape') {
        setSelectedId(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIdRef.current) {
          e.preventDefault();
          handleDeleteSelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (selectedIdRef.current) {
          e.preventDefault();
          handleDuplicateSelected();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [publishModalOpen, handleDeleteSelected, handleDuplicateSelected]);

  // Mount Three.js 2016 Rubix16 Studio 3D Viewport
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 860;
    const height = container.clientHeight || 520;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#6eb6f5');
    scene.fog = new THREE.Fog('#8ac6f7', 190, 440);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const skyTex = createClassicSkyTexture();
    const skyGeo = new THREE.SphereGeometry(420, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyMesh);

    const hemi = new THREE.HemisphereLight('#ffffff', '#8b99a8', 1.15);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff8eb', 1.45);
    sun.position.set(55, 110, 48);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -64;
      sun.shadow.camera.right = 64;
      sun.shadow.camera.top = 64;
      sun.shadow.camera.bottom = -64;
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 260;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    // Baseplate is now an editable StudioBrick (id: 'baseplate') inside bricksGroup!
    // Classic 6x1x6 SpawnLocation Pad
    const spawnTex = createSpawnLocationTexture(maxAnisotropy);
    const spawnGeo = new THREE.BoxGeometry(SPAWN_HALF * 2, SPAWN_TOP_Y, SPAWN_HALF * 2);
    const spawnSideMat = new THREE.MeshStandardMaterial({
      color: '#A3A2A5',
      roughness: 0.55,
    });
    const spawnTopMat = new THREE.MeshStandardMaterial({
      map: spawnTex,
      roughness: 0.48,
    });
    const spawnPad = new THREE.Mesh(spawnGeo, [
      spawnSideMat,
      spawnSideMat,
      spawnTopMat,
      spawnSideMat,
      spawnSideMat,
      spawnSideMat,
    ]);
    spawnPad.position.set(0, SPAWN_TOP_Y / 2, 0);
    spawnPad.receiveShadow = true;
    spawnPad.castShadow = true;
    scene.add(spawnPad);

    // Neutral tintable stud templates for Studio bricks
    const { colorMap: baseStudColor, bumpMap: baseStudBump } =
      createTintableStudTextures(maxAnisotropy);

    // Shared unit geometry + selection outline
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const selectionEdgesGeo = new THREE.EdgesGeometry(unitBoxGeo);
    const selectionLineMat = new THREE.LineBasicMaterial({
      color: '#00a2ff',
      depthTest: true,
    });
    const selectionBox = new THREE.LineSegments(selectionEdgesGeo, selectionLineMat);
    selectionBox.visible = false;
    scene.add(selectionBox);

    const bricksGroup = new THREE.Group();
    scene.add(bricksGroup);
    const meshMap = new Map<string, BrickMeshBundle>();

    const camera = new THREE.PerspectiveCamera(58, width / height, 0.2, 1100);
    camera.position.set(18, 15, 22);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.target.set(0, 1.5, -4);
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.09;
    orbit.maxPolarAngle = Math.PI * 0.495;
    orbit.minDistance = 4;
    orbit.maxDistance = 340;
    orbit.update();

    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSpace('world');
    transformControls.setSize(0.9);
    const transformHelper = transformControls.getHelper();
    scene.add(transformHelper);

    let disposed = false;
    let frameId = 0;
    let renderPending = false;
    let isGizmoDragging = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 30);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const drawFrame = () => {
      renderPending = false;
      if (disposed) return;
      const needsMore = orbit.enableDamping ? orbit.update() : false;
      renderer.render(scene, camera);
      if (needsMore && !disposed) {
        requestRender();
      }
    };

    const requestRender = () => {
      if (disposed || renderPending) return;
      renderPending = true;
      if (isSoftwareGl) {
        afterDraw(drawFrame);
      } else {
        frameId = window.requestAnimationFrame(drawFrame);
      }
    };

    const updateSelectionOutline = (mesh: THREE.Mesh | null) => {
      if (!mesh) {
        selectionBox.visible = false;
        return;
      }
      selectionBox.visible = true;
      selectionBox.position.copy(mesh.position);
      selectionBox.scale.set(
        mesh.scale.x + 0.04,
        mesh.scale.y + 0.04,
        mesh.scale.z + 0.04
      );
    };

    const applyTransformMode = (
      nextTool: StudioTool,
      nextSnap: number,
      nextSelectedId: string | null
    ) => {
      const bundle = nextSelectedId ? meshMap.get(nextSelectedId) ?? null : null;
      if (!bundle) {
        transformControls.detach();
        transformHelper.visible = false;
        updateSelectionOutline(null);
        requestRender();
        return;
      }

      updateSelectionOutline(bundle.mesh);
      if (nextTool === 'select') {
        transformControls.detach();
        transformHelper.visible = false;
      } else {
        transformControls.setMode(nextTool === 'scale' ? 'scale' : 'translate');
        transformControls.setTranslationSnap(nextSnap);
        transformControls.setScaleSnap(nextSnap);
        transformControls.attach(bundle.mesh);
        transformHelper.visible = true;
      }
      requestRender();
    };

    const disposeBundle = (bundle: BrickMeshBundle) => {
      bricksGroup.remove(bundle.mesh);
      bundle.sideMat.dispose();
      bundle.topMat.dispose();
      bundle.topColorTex.dispose();
      bundle.topBumpTex.dispose();
    };

    const syncBricks = (nextBricks: StudioBrick[], nextSelectedId: string | null) => {
      const activeIds = new Set(nextBricks.map((b) => b.id));

      // Remove deleted bricks
      for (const [id, bundle] of meshMap.entries()) {
        if (!activeIds.has(id)) {
          if (transformControls.object === bundle.mesh) {
            transformControls.detach();
          }
          disposeBundle(bundle);
          meshMap.delete(id);
        }
      }

      // Create or update bricks
      for (const brick of nextBricks) {
        let bundle = meshMap.get(brick.id);
        if (!bundle) {
          const topColorTex = baseStudColor.clone();
          topColorTex.colorSpace = THREE.SRGBColorSpace;
          topColorTex.wrapS = THREE.RepeatWrapping;
          topColorTex.wrapT = THREE.RepeatWrapping;
          topColorTex.anisotropy = maxAnisotropy;
          topColorTex.needsUpdate = true;

          const topBumpTex = baseStudBump.clone();
          topBumpTex.wrapS = THREE.RepeatWrapping;
          topBumpTex.wrapT = THREE.RepeatWrapping;
          topBumpTex.anisotropy = maxAnisotropy;
          topBumpTex.needsUpdate = true;

          const sideMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(brick.color),
            roughness: 0.48,
            metalness: 0.0,
            envMapIntensity: 0.3,
          });
          const topMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(brick.color),
            map: topColorTex,
            bumpMap: topBumpTex,
            bumpScale: 0.085,
            roughness: 0.44,
            metalness: 0.0,
            envMapIntensity: 0.3,
          });

          const mesh = new THREE.Mesh(unitBoxGeo, [
            sideMat,
            sideMat,
            topMat,
            sideMat,
            sideMat,
            sideMat,
          ]);
          mesh.userData.brickId = brick.id;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          bricksGroup.add(mesh);

          bundle = { mesh, sideMat, topMat, topColorTex, topBumpTex };
          meshMap.set(brick.id, bundle);
        }

        // Update transform & color & stud tiling (never while user is mid-gizmo-drag on this mesh)
        if (!isGizmoDragging || transformControls.object !== bundle.mesh) {
          bundle.mesh.position.set(brick.x, brick.y, brick.z);
          bundle.mesh.scale.set(brick.sx, brick.sy, brick.sz);
        }
        bundle.sideMat.color.set(brick.color);
        bundle.topMat.color.set(brick.color);
        bundle.topColorTex.repeat.set(Math.max(0.5, brick.sx), Math.max(0.5, brick.sz));
        bundle.topBumpTex.repeat.set(Math.max(0.5, brick.sx), Math.max(0.5, brick.sz));
      }

      applyTransformMode(toolRef.current, snapStudsRef.current, nextSelectedId);
    };

    const commitDraggedMesh = () => {
      const obj = transformControls.object as THREE.Mesh | undefined;
      if (!obj) return;
      const brickId = obj.userData.brickId as string | undefined;
      if (!brickId) return;

      const step = snapStudsRef.current;
      const nextSx = clampStudSize(
        Math.max(0.5, snapValue(obj.scale.x, Math.min(step, 0.5))),
        512
      );
      const nextSy = clampStudSize(
        Math.max(0.5, snapValue(obj.scale.y, Math.min(step, 0.5))),
        256
      );
      const nextSz = clampStudSize(
        Math.max(0.5, snapValue(obj.scale.z, Math.min(step, 0.5))),
        512
      );

      const nextX = clampCoord(snapValue(obj.position.x, step), -256, 256);
      const nextY = clampCoord(snapValue(obj.position.y, Math.min(step, 0.5)), -64, 256);
      const nextZ = clampCoord(snapValue(obj.position.z, step), -256, 256);

      obj.scale.set(nextSx, nextSy, nextSz);
      obj.position.set(nextX, nextY, nextZ);

      const bundle = meshMap.get(brickId);
      if (bundle) {
        bundle.topColorTex.repeat.set(nextSx, nextSz);
        bundle.topBumpTex.repeat.set(nextSx, nextSz);
      }
      updateSelectionOutline(obj);

      setBricks((prev) =>
        prev.map((b) =>
          b.id === brickId
            ? { ...b, x: nextX, y: nextY, z: nextZ, sx: nextSx, sy: nextSy, sz: nextSz }
            : b
        )
      );
    };

    transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean(event.value);
      isGizmoDragging = dragging;
      orbit.enabled = !dragging;
      if (!dragging) {
        commitDraggedMesh();
      }
      requestRender();
    });

    transformControls.addEventListener('objectChange', () => {
      const obj = transformControls.object as THREE.Mesh | undefined;
      if (!obj) return;
      // Live clamp & update stud tiling while dragging scale or move handles
      obj.scale.x = THREE.MathUtils.clamp(obj.scale.x, 0.5, 512);
      obj.scale.y = THREE.MathUtils.clamp(obj.scale.y, 0.5, 256);
      obj.scale.z = THREE.MathUtils.clamp(obj.scale.z, 0.5, 512);
      obj.position.x = THREE.MathUtils.clamp(obj.position.x, -256, 256);
      obj.position.y = THREE.MathUtils.clamp(obj.position.y, -64, 256);
      obj.position.z = THREE.MathUtils.clamp(obj.position.z, -256, 256);

      const brickId = obj.userData.brickId as string | undefined;
      if (brickId) {
        const bundle = meshMap.get(brickId);
        if (bundle) {
          bundle.topColorTex.repeat.set(obj.scale.x, obj.scale.z);
          bundle.topBumpTex.repeat.set(obj.scale.x, obj.scale.z);
        }
      }
      updateSelectionOutline(obj);
      requestRender();
    });

    transformControls.addEventListener('change', requestRender);
    orbit.addEventListener('change', requestRender);

    // Raycast click selection
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let downOnCanvas = false;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      downX = e.clientX;
      downY = e.clientY;
      downOnCanvas = true;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!downOnCanvas || e.button !== 0) return;
      downOnCanvas = false;
      if (isGizmoDragging) return;
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved > 5) return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(bricksGroup.children, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.brickId as string | undefined;
        if (hitId) {
          setSelectedId(hitId);
          const found = bricksRef.current.find((b) => b.id === hitId);
          if (found) setActiveColor(found.color);
          return;
        }
      }
      setSelectedId(null);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (disposed) return;
      const nextW = container.clientWidth || 860;
      const nextH = container.clientHeight || 520;
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
      requestRender();
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    const captureViewport = (kind: 'icon' | 'thumbnail'): string => {
      const prevSelVis = selectionBox.visible;
      const prevGizmoVis = transformHelper.visible;
      selectionBox.visible = false;
      transformHelper.visible = false;

      renderer.render(scene, camera);

      const targetW = kind === 'icon' ? 280 : 560;
      const targetH = kind === 'icon' ? 280 : 315;
      const maxChars =
        kind === 'icon' ? ICON_MAX_DATA_URL_LENGTH : THUMBNAIL_MAX_DATA_URL_LENGTH;

      const dataUrl = cropAndCompressImageSource(
        renderer.domElement,
        targetW,
        targetH,
        maxChars
      );

      selectionBox.visible = prevSelVis;
      transformHelper.visible = prevGizmoVis;
      renderer.render(scene, camera);
      return dataUrl;
    };

    sceneApiRef.current = {
      syncBricks,
      syncTool: applyTransformMode,
      captureViewport,
      getFocusPoint: () => orbit.target.clone(),
      requestRender,
    };

    // Initial sync with any bricks already loaded
    syncBricks(bricksRef.current, selectedIdRef.current);
    requestRender();

    return () => {
      disposed = true;
      sceneApiRef.current = null;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);

      transformControls.detach();
      transformControls.dispose();
      orbit.dispose();

      for (const bundle of meshMap.values()) {
        disposeBundle(bundle);
      }
      meshMap.clear();

      unitBoxGeo.dispose();
      selectionEdgesGeo.dispose();
      selectionLineMat.dispose();
      baseStudColor.dispose();
      baseStudBump.dispose();
      skyGeo.dispose();
      skyMat.dispose();
      skyTex.dispose();
      spawnGeo.dispose();
      spawnSideMat.dispose();
      spawnTopMat.dispose();
      spawnTex.dispose();
      envTarget.dispose();
      roomEnv.dispose();
      renderer.dispose();
      renderer.getContext()?.getExtension('WEBGL_lose_context')?.loseContext();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="space-y-3">
      {/* Studio Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-[26px] font-light text-[#191919] leading-none">
            Rubix16 Studio
          </h1>
          <span className="text-[13px] text-[#606266] truncate max-w-[240px]">
            {editingGameId ? `Editing: ${title}` : title}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* My Places Loader Dropdown */}
          <div className="relative" ref={placesMenuRef}>
            <button
              type="button"
              onClick={() => setPlacesMenuOpen((prev) => !prev)}
              className="h-[34px] px-3 bg-white hover:bg-[#f5f6f7] border border-[#c4c8cc] text-[#191919] text-[13px] font-semibold rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FolderOpen className="w-4 h-4 text-[#0074bd]" />
              <span>My Places ({myPublishedGames.length})</span>
            </button>

            {placesMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-64 bg-white border border-[#c8c8c8] rounded-[3px] shadow-lg z-40 py-1 text-[13px]">
                <button
                  type="button"
                  onClick={handleNewBlankPlace}
                  className="w-full text-left px-3.5 py-2 font-semibold text-[#0074bd] hover:bg-[#eef7fd] border-b border-[#ececec] cursor-pointer"
                >
                  + New Blank Baseplate
                </button>
                {myPublishedGames.length === 0 ? (
                  <div className="px-3.5 py-2.5 text-[#757575]">
                    No published games yet.
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto">
                    {myPublishedGames.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => handleLoadExistingPlace(g)}
                        className={`w-full text-left px-3.5 py-2 hover:bg-[#f2f4f5] flex items-center justify-between gap-2 cursor-pointer ${
                          editingGameId === g.id
                            ? 'bg-[#f2f7fb] font-semibold text-[#0074bd]'
                            : 'text-[#393b3d]'
                        }`}
                      >
                        <span className="truncate">{g.title}</span>
                        <span className="text-[11px] text-[#8c8c8c] shrink-0 tabular-nums">
                          {g.bricks.length} parts
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onPlayTest(title.trim() || 'Studio Test', bricks, true)}
            className="h-[34px] px-3.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[13px] font-semibold rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>Play Test</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPublishModal}
            className="h-[34px] px-4 bg-[#02b757] hover:bg-[#00a250] text-white text-[13.5px] font-semibold rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{editingGameId ? 'Update Game' : 'Publish Game'}</span>
          </button>
        </div>
      </div>

      {studioNotice && (
        <div className="px-3.5 py-2 bg-[#eef8f2] border border-[#b5e4c7] text-[#0b6e39] text-[13px] font-medium rounded-[2px]">
          {studioNotice}
        </div>
      )}

      {/* Main Studio Shell: Classic 2016 Ribbon + Unobstructed 3D Viewport + Collapsible Bottom Dock */}
      <section className="bg-white rounded-[2px] shadow-[0_1px_3px_rgba(0,0,0,0.16)] border border-[#d0d0d0] overflow-hidden">
        {/* Top Studio Ribbon */}
        <div className="bg-[#f3f4f6] border-b border-[#d4d4d4] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Transform Tools */}
            <div className="inline-flex items-center bg-white border border-[#c8c8c8] rounded-[2px] overflow-hidden">
              {(
                [
                  { id: 'select', label: 'Select', icon: MousePointer2, keyHint: '1' },
                  { id: 'move', label: 'Move', icon: Move, keyHint: '2' },
                  { id: 'scale', label: 'Scale', icon: Maximize2, keyHint: '3' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={`${item.label} (${item.keyHint})`}
                    onClick={() => setTool(item.id)}
                    className={`h-[30px] px-2.5 text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0074bd] text-white'
                        : 'text-[#393b3d] hover:bg-[#eef2f6]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="h-5 w-[1px] bg-[#d0d0d0] mx-0.5 hidden sm:block" />

            {/* Spawn Brick Presets */}
            <button
              type="button"
              onClick={() => handleSpawnBrick('brick')}
              className="h-[30px] px-2.5 bg-[#02b757] hover:bg-[#00a250] text-white text-[12.5px] font-semibold rounded-[2px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Spawn Brick</span>
            </button>
            <button
              type="button"
              onClick={() => handleSpawnBrick('block')}
              title="Spawn 4x4x4 Cube"
              className="h-[30px] px-2.5 bg-white hover:bg-[#eef2f6] border border-[#c8c8c8] text-[#393b3d] text-[12px] font-semibold rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              + Cube
            </button>
            <button
              type="button"
              onClick={() => handleSpawnBrick('plate')}
              title="Spawn 8x1x8 Platform"
              className="h-[30px] px-2.5 bg-white hover:bg-[#eef2f6] border border-[#c8c8c8] text-[#393b3d] text-[12px] font-semibold rounded-[2px] cursor-pointer whitespace-nowrap"
            >
              + Platform
            </button>

            {/* Select or Restore Baseplate */}
            <button
              type="button"
              onClick={handleSelectOrRestoreBaseplate}
              title={
                baseplateBrick
                  ? 'Select Baseplate to resize, recolor, move, or delete'
                  : 'Restore Baseplate'
              }
              className={`h-[30px] px-2.5 border text-[12px] font-semibold rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                isBaseplateSelected
                  ? 'bg-[#0074bd] text-white border-[#00619e]'
                  : 'bg-white hover:bg-[#eef2f6] border-[#c8c8c8] text-[#191919]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{baseplateBrick ? 'Baseplate' : '+ Baseplate'}</span>
            </button>

            <div className="h-5 w-[1px] bg-[#d0d0d0] mx-0.5 hidden sm:block" />

            {/* BrickColor Popover */}
            <div className="relative" ref={colorPopoverRef}>
              <button
                type="button"
                onClick={() => setColorPopoverOpen((prev) => !prev)}
                className="h-[30px] px-2.5 bg-white hover:bg-[#eef2f6] border border-[#c8c8c8] text-[#191919] text-[12.5px] font-semibold rounded-[2px] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span
                  className="w-3.5 h-3.5 rounded-[2px] border border-black/25 shrink-0"
                  style={{ backgroundColor: selectedBrick?.color ?? activeColor }}
                />
                <Palette className="w-3.5 h-3.5 text-[#606266]" />
                <span>Color</span>
              </button>

              {colorPopoverOpen && (
                <div className="absolute left-0 mt-1.5 w-[244px] bg-white border border-[#c4c8cc] rounded-[3px] shadow-xl p-2.5 z-40">
                  <div className="flex items-center justify-between text-[11.5px] text-[#606266] mb-2">
                    <span className="font-semibold text-[#191919]">2016 BrickColor</span>
                    <span className="truncate max-w-[125px]">
                      {getBrickColorName(selectedBrick?.color ?? activeColor)}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {ROBLOX_BRICK_COLORS.map((swatch) => {
                      const currentHex = (selectedBrick?.color ?? activeColor).toUpperCase();
                      const isCurrent = swatch.hex.toUpperCase() === currentHex;
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          title={swatch.name}
                          aria-label={swatch.name}
                          onClick={() => {
                            handleApplyColor(swatch.hex);
                            setColorPopoverOpen(false);
                          }}
                          className={`w-8 h-7 rounded-[2px] border cursor-pointer transition-transform hover:scale-105 ${
                            isCurrent
                              ? 'border-[#0074bd] ring-2 ring-[#00a2ff]'
                              : 'border-black/25'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Duplicate / Delete */}
            <button
              type="button"
              disabled={!selectedBrick}
              onClick={handleDuplicateSelected}
              title="Duplicate Selected (Ctrl+D)"
              className="h-[30px] px-2 bg-white hover:bg-[#eef2f6] disabled:opacity-45 border border-[#c8c8c8] text-[#393b3d] text-[12px] font-semibold rounded-[2px] inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Duplicate</span>
            </button>
            <button
              type="button"
              disabled={!selectedBrick}
              onClick={handleDeleteSelected}
              title="Delete Selected (Del)"
              className="h-[30px] px-2 bg-white hover:bg-[#fff2f2] disabled:opacity-45 border border-[#c8c8c8] text-[#c92a2a] text-[12px] font-semibold rounded-[2px] inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Delete</span>
            </button>
          </div>

          {/* Right: Snap & Part Count */}
          <div className="flex items-center gap-2 text-[12px] text-[#606266]">
            <label className="inline-flex items-center gap-1.5">
              <span className="font-medium">Snap:</span>
              <select
                value={snapStuds}
                onChange={(e) => setSnapStuds(Number(e.target.value) as 0.5 | 1 | 2)}
                className="h-[28px] px-1.5 bg-white border border-[#c8c8c8] rounded-[2px] text-[12px] text-[#191919] focus:outline-none"
              >
                <option value={0.5}>0.5 stud</option>
                <option value={1}>1 stud</option>
                <option value={2}>2 studs</option>
              </select>
            </label>
            <span className="px-2 py-0.5 bg-white border border-[#d4d4d4] rounded-[2px] tabular-nums font-medium text-[#393b3d]">
              {bricks.length} / {STUDIO_MAX_BRICKS} Parts
            </span>
          </div>
        </div>

        {/* Unobstructed 3D Studio Viewport (Zero floating side panels, zero backdrop-blur) */}
        <div className="relative w-full h-[460px] sm:h-[520px] bg-[#6eb6f5]">
          <div ref={viewportRef} className="w-full h-full" />

          {/* Subtle bottom-right inspector toggle button */}
          <button
            type="button"
            onClick={() => setInspectorOpen((prev) => !prev)}
            className="absolute bottom-2.5 right-2.5 z-10 h-[28px] px-2.5 bg-[#1f2329]/85 hover:bg-[#1f2329] text-white text-[12px] font-semibold rounded-[2px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {inspectorOpen ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Inspector</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Inspector</span>
              </>
            )}
          </button>
        </div>

        {/* Collapsible Bottom Brick Inspector Dock */}
        {inspectorOpen && (
          <div className="bg-[#f8f9fa] border-t border-[#d4d4d4] px-3.5 py-2.5">
            {selectedBrick ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Selected Part Name + Size (Scale) & Pos Controls */}
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 bg-[#0074bd] text-white text-[11.5px] font-bold rounded-[2px] uppercase tracking-wide">
                      {isBaseplateSelected ? 'Baseplate' : 'Brick'}
                    </span>
                    {isBaseplateSelected && (
                      <button
                        type="button"
                        onClick={handleResetBaseplate}
                        title="Reset Baseplate to 256×4×256 Dark Stone Grey"
                        className="h-[24px] px-2 bg-white hover:bg-[#eef2f6] border border-[#c8c8c8] text-[#393b3d] text-[11.5px] font-semibold rounded-[2px] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-bold text-[#191919] uppercase tracking-wide mr-0.5">
                      Size
                    </span>
                    {(
                      [
                        {
                          key: 'sx' as const,
                          label: 'X',
                          max: 512,
                          stepAmount: isBaseplateSelected ? 16 : snapStuds,
                        },
                        {
                          key: 'sy' as const,
                          label: 'Y',
                          max: 256,
                          stepAmount: snapStuds,
                        },
                        {
                          key: 'sz' as const,
                          label: 'Z',
                          max: 512,
                          stepAmount: isBaseplateSelected ? 16 : snapStuds,
                        },
                      ]
                    ).map((axis) => (
                      <div
                        key={axis.key}
                        className="inline-flex items-center bg-white border border-[#c8c8c8] rounded-[2px] overflow-hidden"
                      >
                        <span className="px-1.5 text-[11px] font-bold text-[#606266] bg-[#f1f3f5] border-r border-[#e0e0e0]">
                          {axis.label}
                        </span>
                        <button
                          type="button"
                          aria-label={`Decrease ${axis.label}`}
                          onClick={() => handleStepSelectedField(axis.key, -axis.stepAmount)}
                          className="w-5 h-[26px] text-[#393b3d] hover:bg-[#eef2f6] text-[12px] font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          step={axis.stepAmount}
                          min={0.5}
                          max={axis.max}
                          value={selectedBrick[axis.key]}
                          onChange={(e) =>
                            handleUpdateSelectedField(axis.key, Number(e.target.value))
                          }
                          className="w-12 h-[26px] text-center text-[12px] text-[#191919] tabular-nums focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${axis.label}`}
                          onClick={() => handleStepSelectedField(axis.key, axis.stepAmount)}
                          className="w-5 h-[26px] text-[#393b3d] hover:bg-[#eef2f6] text-[12px] font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Position Controls */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[12px] font-bold text-[#191919] uppercase tracking-wide mr-0.5">
                      Pos
                    </span>
                    {(
                      [
                        { key: 'x', label: 'X' },
                        { key: 'y', label: 'Y' },
                        { key: 'z', label: 'Z' },
                      ] as const
                    ).map((axis) => (
                      <div
                        key={axis.key}
                        className="inline-flex items-center bg-white border border-[#c8c8c8] rounded-[2px] overflow-hidden"
                      >
                        <span className="px-1.5 text-[11px] font-bold text-[#606266] bg-[#f1f3f5] border-r border-[#e0e0e0]">
                          {axis.label}
                        </span>
                        <input
                          type="number"
                          step={snapStuds}
                          value={selectedBrick[axis.key]}
                          onChange={(e) =>
                            handleUpdateSelectedField(axis.key, Number(e.target.value))
                          }
                          className="w-12 h-[26px] px-1 text-center text-[12px] text-[#191919] tabular-nums focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Swatches for Selected Brick / Baseplate */}
                <div className="flex items-center gap-1.5">
                  {(isBaseplateSelected
                    ? [
                        '#635F62',
                        '#4B974B',
                        '#A4BD47',
                        '#D7C59A',
                        '#0D69AC',
                        '#C4281C',
                        '#F8F8F8',
                        '#694028',
                        '#1B2A35',
                      ]
                    : [
                        '#C4281C',
                        '#0D69AC',
                        '#4B974B',
                        '#F5CD30',
                        '#DA8541',
                        '#6225D1',
                        '#F8F8F8',
                        '#A3A2A5',
                        '#1B2A35',
                      ]
                  ).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={getBrickColorName(hex)}
                      onClick={() => handleApplyColor(hex)}
                      className={`w-6 h-6 rounded-[2px] border cursor-pointer ${
                        selectedBrick.color.toUpperCase() === hex
                          ? 'border-[#0074bd] ring-2 ring-[#00a2ff]'
                          : 'border-black/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#606266]">
                <span>
                  Click the <strong>Baseplate</strong> or any brick in 3D to move, scale, color, or delete it · Click <strong>+ Spawn Brick</strong> to add parts · Press <strong>Esc</strong> to deselect.
                </span>
                <button
                  type="button"
                  onClick={onBackToGames}
                  className="text-[#0074bd] hover:underline font-semibold cursor-pointer whitespace-nowrap"
                >
                  Browse Published Games
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Classic 2016 Publish Game to Rubix16 Modal */}
      {publishModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-game-modal-title"
          onClick={() => !publishing && setPublishModalOpen(false)}
        >
          <div
            className="w-full max-w-[660px] bg-white rounded-[3px] shadow-2xl border border-[#c8c8c8] overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0074bd] text-white">
              <h2 id="publish-game-modal-title" className="text-[17px] font-semibold">
                {editingGameId ? 'Update Published Game' : 'Publish Game to Rubix16'}
              </h2>
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPublishModalOpen(false)}
                aria-label="Close publish modal"
                className="p-1 text-white/85 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePublishSubmit} className="p-5 space-y-4">
              {/* Game Title */}
              <div>
                <label
                  htmlFor="studio-game-title"
                  className="block text-[13px] font-semibold text-[#191919] mb-1"
                >
                  Game Name
                </label>
                <input
                  id="studio-game-title"
                  type="text"
                  required
                  maxLength={GAME_TITLE_MAX_LENGTH}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="My Awesome Obby"
                  className="w-full h-[38px] px-3 text-[14.5px] text-[#191919] border border-[#b8b8b8] rounded-[2px] focus:border-[#00a2ff] focus:outline-none"
                />
              </div>

              {/* Game Description */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="studio-game-description"
                    className="text-[13px] font-semibold text-[#191919]"
                  >
                    Game Description
                  </label>
                  <span className="text-[11.5px] text-[#757575] tabular-nums">
                    {description.length} / {GAME_DESCRIPTION_MAX_LENGTH}
                  </span>
                </div>
                <textarea
                  id="studio-game-description"
                  rows={3}
                  maxLength={GAME_DESCRIPTION_MAX_LENGTH}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe your Rubix16 game for players..."
                  className="w-full px-3 py-2 text-[14px] text-[#191919] border border-[#b8b8b8] rounded-[2px] focus:border-[#00a2ff] focus:outline-none resize-none"
                />
              </div>

              {/* Main Page Icon (1:1) & Game Page Thumbnail (16:9) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-1">
                {/* 1:1 Main Page Icon */}
                <div className="sm:col-span-5 bg-[#f7f8fa] border border-[#dcdcdc] rounded-[2px] p-3 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="text-[13px] font-semibold text-[#191919]">
                      Main Page Icon (1:1)
                    </div>
                    <div className="text-[11.5px] text-[#757575]">
                      Shown on the Games page card
                    </div>
                  </div>

                  <div className="w-[140px] h-[140px] mx-auto bg-[#8ecaff] border border-[#cfcfcf] rounded-[2px] overflow-hidden flex items-center justify-center">
                    {iconDataUrl ? (
                      <img
                        src={iconDataUrl}
                        alt="Main page game icon preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[12px] text-[#4f5256]">No icon yet</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCaptureImage('icon')}
                      className="flex-1 h-[30px] px-2 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[12px] font-semibold rounded-[2px] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Capture</span>
                    </button>
                    <label className="flex-1 h-[30px] px-2 bg-white hover:bg-[#eef2f6] border border-[#c4c8cc] text-[#191919] text-[12px] font-semibold rounded-[2px] inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleUploadImageFile(e, 'icon')}
                      />
                    </label>
                  </div>
                </div>

                {/* 16:9 Game Page Thumbnail */}
                <div className="sm:col-span-7 bg-[#f7f8fa] border border-[#dcdcdc] rounded-[2px] p-3 flex flex-col justify-between gap-2.5">
                  <div>
                    <div className="text-[13px] font-semibold text-[#191919]">
                      Game Page Thumbnail (16:9)
                    </div>
                    <div className="text-[11.5px] text-[#757575]">
                      Shown as the widescreen banner on your Game page
                    </div>
                  </div>

                  <div className="w-full aspect-video bg-[#8ecaff] border border-[#cfcfcf] rounded-[2px] overflow-hidden flex items-center justify-center">
                    {thumbnailDataUrl ? (
                      <img
                        src={thumbnailDataUrl}
                        alt="Game page thumbnail preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[12px] text-[#4f5256]">No thumbnail yet</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCaptureImage('thumbnail')}
                      className="flex-1 h-[30px] px-2.5 bg-[#00a2ff] hover:bg-[#008ce0] text-white text-[12px] font-semibold rounded-[2px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Capture Viewport</span>
                    </button>
                    <label className="flex-1 h-[30px] px-2.5 bg-white hover:bg-[#eef2f6] border border-[#c4c8cc] text-[#191919] text-[12px] font-semibold rounded-[2px] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Image</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => void handleUploadImageFile(e, 'thumbnail')}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {(uploadError || publishError) && (
                <p
                  role="alert"
                  className="text-[13px] text-[#c92a2a] bg-[#fff5f5] border border-[#f5c2c7] px-3 py-2 rounded-[2px]"
                >
                  {uploadError || publishError}
                </p>
              )}

              <div className="pt-2 border-t border-[#e6e6e6] flex items-center justify-between gap-3">
                <span className="text-[12.5px] text-[#757575] tabular-nums">
                  {bricks.length} brick{bricks.length === 1 ? '' : 's'} will be published
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={() => setPublishModalOpen(false)}
                    className="h-[36px] px-4 text-[13.5px] font-semibold text-[#606266] hover:text-[#191919] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={publishing}
                    className="h-[36px] px-5 bg-[#02b757] hover:bg-[#00a250] disabled:opacity-65 text-white text-[14px] font-semibold rounded-[3px] cursor-pointer whitespace-nowrap"
                  >
                    {publishing
                      ? 'Publishing...'
                      : editingGameId
                        ? 'Save & Update'
                        : 'Publish Game'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
