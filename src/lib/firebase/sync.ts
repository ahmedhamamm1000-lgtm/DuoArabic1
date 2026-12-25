import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase/index';
import { sanitizeForFirestore, syncPublicProfileDoc, type ExtendedPlatformUser } from '@/src/lib/firebase/cloudData';
import { useUserStore } from '@/src/stores/userStore';
import { useEndlessStore } from '@/src/stores/endlessStore';
import { useLabStore } from '@/src/stores/labStore';

let activeUid: string | null = null;
let activeUserSnapshot: ExtendedPlatformUser | null = null;
let unsubscribers: Array<() => void> = [];
let progressTimer: ReturnType<typeof setTimeout> | null = null;
let endlessTimer: ReturnType<typeof setTimeout> | null = null;
let labTimer: ReturnType<typeof setTimeout> | null = null;
let lastProgressHash = '';
let lastEndlessHash = '';
let lastLabHash = '';
let hydrating = false;

function buildProgressPayload(uid: string) {
  const s = useUserStore.getState();
  return sanitizeForFirestore({
    ownerUid: uid,
    xp: Number(s.xp || 0),
    gems: Number(s.gems || 0),
    streak: Number(s.streak || 0),
    longestStreak: Number(s.longestStreak || 0),
    lastActiveDate: s.lastActiveDate || '',
    todayXp: Number(s.todayXp || 0),
    todayDate: s.todayDate || '',
    cefrLevel: s.cefrLevel || 'A1',
    skillTreePath: s.skillTreePath || 'general',
    learningStyle: s.learningStyle || 'visual',
    completedLessons: (s.completedLessons || []).slice(0, 500),
    legendaryLessons: (s.legendaryLessons || []).slice(0, 500),
    weakTopics: (s.weakTopics || []).slice(0, 50),
    badgesUnlocked: (s.badgesUnlocked || []).slice(0, 100),
    cardsUnlocked: (s.cardsUnlocked || []).slice(0, 100),
    settings: s.settings,
    pet: s.pet,
    wordsReadTotal: Number(s.wordsReadTotal || 0),
    dailyMysteryClaimedDate: s.dailyMysteryClaimedDate || '',
    streakFreezeUsedDate: s.streakFreezeUsedDate || '',
    roomCode: s.roomCode || '',
    vocabNotes: (s.vocabNotes || []).slice(0, 200),
    friends: (s.friends || []).slice(0, 100),
    victoryJournal: (s.victoryJournal || []).slice(0, 80),
    moodHistory: (s.moodHistory || []).slice(0, 50),
    certificates: (s.certificates || []).slice(0, 50),
    updatedAt: new Date().toISOString(),
  });
}

function buildEndlessPayload(uid: string) {
  const s = useEndlessStore.getState();
  return sanitizeForFirestore({
    ownerUid: uid,
    currentStage: Number(s.currentStage || 1),
    bestStage: Number(s.bestStage || 1),
    totalStagesCleared: Number(s.totalStagesCleared || 0),
    totalEndlessXp: Number(s.totalEndlessXp || 0),
    totalEndlessGems: Number(s.totalEndlessGems || 0),
    comboCount: Number(s.comboCount || 0),
    bestCombo: Number(s.bestCombo || 0),
    selectedTrack: s.selectedTrack || 'auto',
    challengeMode: s.challengeMode || 'standard',
    autoAdvance: Boolean(s.autoAdvance),
    aiEnabled: Boolean(s.aiEnabled),
    milestonesUnlocked: (s.milestonesUnlocked || []).slice(0, 100),
    clearedHistory: (s.clearedHistory || []).slice(0, 50),
    updatedAt: new Date().toISOString(),
  });
}

function buildLabPayload(uid: string) {
  const s = useLabStore.getState();
  return sanitizeForFirestore({
    ownerUid: uid,
    theme: s.theme === 'dark' ? 'dark' : 'light',
    cognitiveLoad: Number(s.cognitiveLoad || 32),
    nBackBest: Number(s.nBackBest || 2),
    reactionBestMs: Number(s.reactionBestMs || 0),
    mentalImagesCount: Number(s.mentalImagesCount || 0),
    waterGlasses: Number(s.waterGlasses || 0),
    waterDate: s.waterDate || '',
    sleepQuality: Number(s.sleepQuality || 4),
    breathingSessions: Number(s.breathingSessions || 0),
    stepsToday: Number(s.stepsToday || 0),
    focusSessions: Number(s.focusSessions || 0),
    puzzlesSolved: Number(s.puzzlesSolved || 0),
    chronotype: s.chronotype || 'bear',
    energyLevel: s.energyLevel || 'medium',
    currentMood: s.currentMood || 'focused',
    contextPlace: s.contextPlace || 'home',
    industryTrack: s.industryTrack || 'banking',
    complianceCompleted: (s.complianceCompleted || []).slice(0, 100),
    sleepReviewDoneDate: s.sleepReviewDoneDate || '',
    writingHistory: (s.writingHistory || []).slice(0, 30),
    updatedAt: new Date().toISOString(),
  });
}

function stableHash(payload: Record<string, unknown>): string {
  const { updatedAt: _ignore, ...rest } = payload;
  try {
    return JSON.stringify(rest);
  } catch {
    return String(Date.now());
  }
}

async function flushProgress(uid: string) {
  const payload = buildProgressPayload(uid);
  const hash = stableHash(payload);
  if (hash === lastProgressHash) return;
  try {
    await setDoc(doc(db, 'userProgress', uid), payload);
    lastProgressHash = hash;
    if (activeUserSnapshot) {
      const nextStats = {
        xp: payload.xp,
        streak: payload.streak,
        lessons: payload.completedLessons.length,
        level: payload.cefrLevel,
      };
      activeUserSnapshot = { ...activeUserSnapshot, publicStats: nextStats };
      void setDoc(doc(db, 'users', uid), { publicStats: nextStats, lastSeenAt: new Date().toISOString() }, { merge: true }).catch(() => {});
      void syncPublicProfileDoc(activeUserSnapshot).catch(() => {});
    }
  } catch (err) {
    console.warn('Cloud progress sync failed:', err);
  }
}

async function flushEndless(uid: string) {
  const payload = buildEndlessPayload(uid);
  const hash = stableHash(payload);
  if (hash === lastEndlessHash) return;
  try {
    await setDoc(doc(db, 'userEndless', uid), payload);
    lastEndlessHash = hash;
  } catch (err) {
    console.warn('Cloud endless sync failed:', err);
  }
}

async function flushLab(uid: string) {
  const payload = buildLabPayload(uid);
  const hash = stableHash(payload);
  if (hash === lastLabHash) return;
  try {
    await setDoc(doc(db, 'userLab', uid), payload);
    lastLabHash = hash;
  } catch (err) {
    console.warn('Cloud lab sync failed:', err);
  }
}

export async function startCloudSync(user: ExtendedPlatformUser): Promise<void> {
  const uid = user.id;
  activeUserSnapshot = user;
  if (activeUid === uid) return;
  stopCloudSync();
  activeUid = uid;
  hydrating = true;

  try {
    // 1. Pull cloud data for progress, endless stages, and lab settings
    const [progSnap, endSnap, labSnap] = await Promise.all([
      getDoc(doc(db, 'userProgress', uid)).catch((e) => {
        handleFirestoreError(e, OperationType.GET, `userProgress/${uid}`);
      }),
      getDoc(doc(db, 'userEndless', uid)).catch(() => null),
      getDoc(doc(db, 'userLab', uid)).catch(() => null),
    ]);

    if (progSnap && progSnap.exists()) {
      const data = progSnap.data() as Record<string, unknown>;
      const current = useUserStore.getState();
      useUserStore.setState({
        xp: typeof data.xp === 'number' ? data.xp : current.xp,
        gems: typeof data.gems === 'number' ? data.gems : current.gems,
        streak: typeof data.streak === 'number' ? data.streak : current.streak,
        longestStreak: typeof data.longestStreak === 'number' ? data.longestStreak : current.longestStreak,
        lastActiveDate: typeof data.lastActiveDate === 'string' ? data.lastActiveDate : current.lastActiveDate,
        todayXp: typeof data.todayXp === 'number' ? data.todayXp : current.todayXp,
        todayDate: typeof data.todayDate === 'string' ? data.todayDate : current.todayDate,
        cefrLevel: (data.cefrLevel as typeof current.cefrLevel) || current.cefrLevel,
        skillTreePath: (data.skillTreePath as typeof current.skillTreePath) || current.skillTreePath,
        learningStyle: (data.learningStyle as typeof current.learningStyle) || current.learningStyle,
        completedLessons: Array.isArray(data.completedLessons) ? (data.completedLessons as string[]) : current.completedLessons,
        legendaryLessons: Array.isArray(data.legendaryLessons) ? (data.legendaryLessons as string[]) : current.legendaryLessons,
        weakTopics: Array.isArray(data.weakTopics) ? (data.weakTopics as string[]) : current.weakTopics,
        badgesUnlocked: Array.isArray(data.badgesUnlocked) ? (data.badgesUnlocked as string[]) : current.badgesUnlocked,
        cardsUnlocked: Array.isArray(data.cardsUnlocked) ? (data.cardsUnlocked as string[]) : current.cardsUnlocked,
        settings: data.settings ? { ...current.settings, ...(data.settings as typeof current.settings) } : current.settings,
        pet: data.pet ? { ...current.pet, ...(data.pet as typeof current.pet) } : current.pet,
        wordsReadTotal: typeof data.wordsReadTotal === 'number' ? data.wordsReadTotal : current.wordsReadTotal,
        dailyMysteryClaimedDate: typeof data.dailyMysteryClaimedDate === 'string' ? data.dailyMysteryClaimedDate : current.dailyMysteryClaimedDate,
        streakFreezeUsedDate: typeof data.streakFreezeUsedDate === 'string' ? data.streakFreezeUsedDate : current.streakFreezeUsedDate,
        roomCode: typeof data.roomCode === 'string' && data.roomCode ? data.roomCode : current.roomCode,
        vocabNotes: Array.isArray(data.vocabNotes) ? (data.vocabNotes as typeof current.vocabNotes) : current.vocabNotes,
        friends: Array.isArray(data.friends) ? (data.friends as typeof current.friends) : current.friends,
        victoryJournal: Array.isArray(data.victoryJournal) ? (data.victoryJournal as typeof current.victoryJournal) : current.victoryJournal,
        moodHistory: Array.isArray(data.moodHistory) ? (data.moodHistory as typeof current.moodHistory) : current.moodHistory,
        certificates: Array.isArray(data.certificates) ? (data.certificates as typeof current.certificates) : current.certificates,
      });
      lastProgressHash = stableHash(buildProgressPayload(uid));
    } else {
      // Seed initial cloud progress document once for new user
      await flushProgress(uid);
    }

    if (endSnap && endSnap.exists()) {
      const data = endSnap.data() as Record<string, unknown>;
      const cur = useEndlessStore.getState();
      useEndlessStore.setState({
        currentStage: typeof data.currentStage === 'number' ? data.currentStage : cur.currentStage,
        bestStage: typeof data.bestStage === 'number' ? data.bestStage : cur.bestStage,
        totalStagesCleared: typeof data.totalStagesCleared === 'number' ? data.totalStagesCleared : cur.totalStagesCleared,
        totalEndlessXp: typeof data.totalEndlessXp === 'number' ? data.totalEndlessXp : cur.totalEndlessXp,
        totalEndlessGems: typeof data.totalEndlessGems === 'number' ? data.totalEndlessGems : cur.totalEndlessGems,
        comboCount: typeof data.comboCount === 'number' ? data.comboCount : cur.comboCount,
        bestCombo: typeof data.bestCombo === 'number' ? data.bestCombo : cur.bestCombo,
        selectedTrack: (data.selectedTrack as typeof cur.selectedTrack) || cur.selectedTrack,
        challengeMode: (data.challengeMode as typeof cur.challengeMode) || cur.challengeMode,
        autoAdvance: typeof data.autoAdvance === 'boolean' ? data.autoAdvance : cur.autoAdvance,
        aiEnabled: typeof data.aiEnabled === 'boolean' ? data.aiEnabled : cur.aiEnabled,
        milestonesUnlocked: Array.isArray(data.milestonesUnlocked) ? (data.milestonesUnlocked as number[]) : cur.milestonesUnlocked,
        clearedHistory: Array.isArray(data.clearedHistory) ? (data.clearedHistory as typeof cur.clearedHistory) : cur.clearedHistory,
      });
      lastEndlessHash = stableHash(buildEndlessPayload(uid));
    } else {
      await flushEndless(uid);
    }

    if (labSnap && labSnap.exists()) {
      const data = labSnap.data() as Record<string, unknown>;
      const cur = useLabStore.getState();
      useLabStore.setState({
        theme: data.theme === 'dark' || data.theme === 'light' ? data.theme : cur.theme,
        cognitiveLoad: typeof data.cognitiveLoad === 'number' ? data.cognitiveLoad : cur.cognitiveLoad,
        nBackBest: typeof data.nBackBest === 'number' ? data.nBackBest : cur.nBackBest,
        reactionBestMs: typeof data.reactionBestMs === 'number' ? data.reactionBestMs : cur.reactionBestMs,
        mentalImagesCount: typeof data.mentalImagesCount === 'number' ? data.mentalImagesCount : cur.mentalImagesCount,
        waterGlasses: typeof data.waterGlasses === 'number' ? data.waterGlasses : cur.waterGlasses,
        waterDate: typeof data.waterDate === 'string' ? data.waterDate : cur.waterDate,
        sleepQuality: typeof data.sleepQuality === 'number' ? data.sleepQuality : cur.sleepQuality,
        breathingSessions: typeof data.breathingSessions === 'number' ? data.breathingSessions : cur.breathingSessions,
        stepsToday: typeof data.stepsToday === 'number' ? data.stepsToday : cur.stepsToday,
        focusSessions: typeof data.focusSessions === 'number' ? data.focusSessions : cur.focusSessions,
        puzzlesSolved: typeof data.puzzlesSolved === 'number' ? data.puzzlesSolved : cur.puzzlesSolved,
        chronotype: (data.chronotype as typeof cur.chronotype) || cur.chronotype,
        energyLevel: (data.energyLevel as typeof cur.energyLevel) || cur.energyLevel,
        currentMood: (data.currentMood as typeof cur.currentMood) || cur.currentMood,
        contextPlace: (data.contextPlace as typeof cur.contextPlace) || cur.contextPlace,
        industryTrack: (data.industryTrack as typeof cur.industryTrack) || cur.industryTrack,
        complianceCompleted: Array.isArray(data.complianceCompleted) ? (data.complianceCompleted as string[]) : cur.complianceCompleted,
        sleepReviewDoneDate: typeof data.sleepReviewDoneDate === 'string' ? data.sleepReviewDoneDate : cur.sleepReviewDoneDate,
        writingHistory: Array.isArray(data.writingHistory) ? (data.writingHistory as typeof cur.writingHistory) : cur.writingHistory,
      });
      lastLabHash = stableHash(buildLabPayload(uid));
    } else {
      await flushLab(uid);
    }
  } finally {
    hydrating = false;
  }

  // 2. Subscribe to local store changes with debounced Firestore writes (>= 1.8s)
  unsubscribers.push(
    useUserStore.subscribe(() => {
      if (hydrating || activeUid !== uid) return;
      if (progressTimer) clearTimeout(progressTimer);
      progressTimer = setTimeout(() => {
        if (activeUid === uid) void flushProgress(uid);
      }, 1800);
    })
  );

  unsubscribers.push(
    useEndlessStore.subscribe(() => {
      if (hydrating || activeUid !== uid) return;
      if (endlessTimer) clearTimeout(endlessTimer);
      endlessTimer = setTimeout(() => {
        if (activeUid === uid) void flushEndless(uid);
      }, 2000);
    })
  );

  unsubscribers.push(
    useLabStore.subscribe(() => {
      if (hydrating || activeUid !== uid) return;
      if (labTimer) clearTimeout(labTimer);
      labTimer = setTimeout(() => {
        if (activeUid === uid) void flushLab(uid);
      }, 2000);
    })
  );
}

export function stopCloudSync(): void {
  activeUid = null;
  activeUserSnapshot = null;
  lastProgressHash = '';
  lastEndlessHash = '';
  lastLabHash = '';
  for (const unsub of unsubscribers) {
    try {
      unsub();
    } catch {
      // ignore
    }
  }
  unsubscribers = [];
  if (progressTimer) clearTimeout(progressTimer);
  if (endlessTimer) clearTimeout(endlessTimer);
  if (labTimer) clearTimeout(labTimer);
  progressTimer = null;
  endlessTimer = null;
  labTimer = null;
}

export async function forceSyncAllNow(): Promise<void> {
  if (!activeUid) return;
  await Promise.all([
    flushProgress(activeUid),
    flushEndless(activeUid),
    flushLab(activeUid),
  ]);
}
