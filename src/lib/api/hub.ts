import { auth } from '@/src/lib/firebase/index';
import {
  buildRealtimeStats,
  DEFAULT_SHOP_ITEMS,
  deleteCollectionDoc,
  exportFullFirestoreBackup,
  fetchModerationWords,
  fetchPointsConfig,
  listAllUsers,
  listAuditLogs,
  listCollection,
  listLeaderboardRows,
  listMyTickets,
  listNotificationsForUser,
  saveModerationWords,
  savePointsConfig,
  setCollectionDoc,
  updateCollectionDoc,
  writeAuditLog,
  type ExtendedPlatformUser,
} from '@/src/lib/firebase/cloudData';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '@/src/lib/firebase/index';

export interface InAppNotification {
  id: string;
  titleAr: string;
  bodyAr: string;
  category: string;
  link?: string;
  sentAt: string;
  read: boolean;
  targetType?: string;
  targetUserId?: string;
}

export interface RoomQuestion {
  id: string;
  promptAr: string;
  options: string[];
  correctAnswer: string;
}

export interface RoomMember {
  userId: string;
  username: string;
  displayName: string;
  avatar: string;
  avatarFrame: string;
  score: number;
  correctCount: number;
  lastAnswerMs: number;
  joinedAt: string;
}

export interface RoomItem {
  id: string;
  titleAr: string;
  descriptionAr: string;
  kind: 'study' | 'challenge' | 'battle_1v1' | 'group';
  mode?: 'fastest' | 'accuracy' | 'xp_race' | 'survival';
  topic: string;
  cefr: string;
  hostUserId: string;
  hostName: string;
  status: string;
  maxMembers: number;
  isPrivate: boolean;
  inviteCode: string;
  goalLessons?: number;
  completedLessons?: number;
  pomodoroEndsAt?: string | null;
  pomodoroMinutes?: number;
  questions: RoomQuestion[];
  members: RoomMember[];
  membersCount?: number;
  winnerUsername?: string;
  createdAt: string;
}

export interface ChatMsg {
  id: string;
  channel: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatar: string;
  senderTitle: string;
  senderRole: string;
  text: string;
  flagged: boolean;
  createdAt: string;
}

export interface CompetitionItem {
  id: string;
  titleAr: string;
  descriptionAr: string;
  scope: 'individual' | 'team' | 'group';
  region: string;
  kind: 'speed' | 'accuracy' | 'xp' | 'speaking' | 'writing' | 'translation';
  seasonalTag?: string;
  status: 'upcoming' | 'active' | 'ended' | 'cancelled';
  startAt: string;
  endAt: string;
  maxParticipants: number;
  rewardCoins: number;
  rewardGems: number;
  rewardTitleAr: string;
  rewardsDistributed: boolean;
  participants: {
    userId: string;
    username: string;
    displayName: string;
    avatar: string;
    avatarFrame: string;
    country: string;
    score: number;
    accuracy: number;
  }[];
}

export interface LeaderboardRow {
  shareHandle: string;
  displayName: string;
  avatar: string;
  avatarFrame: string;
  country: string;
  title: string;
  xp: number;
  streak: number;
  elo: number;
  league: string;
}

export interface ShopItem {
  id: string;
  nameAr: string;
  descriptionAr: string;
  category: 'frame' | 'cover' | 'title' | 'booster' | 'mystery' | 'voucher';
  costCoins: number;
  costGems: number;
  payloadValue: string;
  active: boolean;
  stock: number;
}

export interface CouponItem {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  amount: number;
  maxUses: number;
  usedCount: number;
  expiresAt: string;
  active: boolean;
  descriptionAr: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  username: string;
  subjectAr: string;
  messageAr: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  replies: { id: string; senderName: string; isAdmin: boolean; text: string; createdAt: string }[];
  createdAt: string;
}

export interface ModerationReport {
  id: string;
  reporterUsername: string;
  reporterUid?: string;
  targetType: string;
  targetId: string;
  reasonAr: string;
  status: string;
  adminNote: string;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorUsername: string;
  action: string;
  target: string;
  detailAr: string;
  ip: string;
  createdAt: string;
}

export interface CmsLesson {
  id: string;
  titleAr: string;
  unitAr: string;
  cefr: string;
  descriptionAr: string;
  published: boolean;
  createdAt: string;
}

export interface PointsConfig {
  lessonXp: number;
  lessonCoins: number;
  competitionWinCoins: number;
  competitionWinGems: number;
  referralRewardCoins: number;
  referralRewardGems: number;
  dailyChallengeCoins: number;
  dailyChallengeGems: number;
  dailyCoinCap: number;
  eloKFactor: number;
  trialDays: number;
  autoTournamentEnabled: boolean;
}

export interface RealtimeStats {
  onlineNow: number;
  newToday: number;
  revenueToday: number;
  totalXp: number;
  totalLessons: number;
  activeCompetitions: number;
  activeRooms: number;
  openTickets: number;
  openReports: number;
  chatMessagesCount: number;
  referralsCount: number;
  currency: string;
}

async function getCurrentProfile(): Promise<ExtendedPlatformUser | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? (snap.data() as ExtendedPlatformUser) : null;
}

function nowIso() {
  return new Date().toISOString();
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

const DEFAULT_QUESTIONS: RoomQuestion[] = [
  { id: 'q1', promptAr: 'ما معنى "Good morning"؟', options: ['صباح الخير', 'مساء الخير', 'تصبح على خير', 'إلى اللقاء'], correctAnswer: 'صباح الخير' },
  { id: 'q2', promptAr: 'اختر الترجمة الصحيحة لكلمة "Library"', options: ['مكتبة', 'مدرسة', 'مطعم', 'مستشفى'], correctAnswer: 'مكتبة' },
  { id: 'q3', promptAr: 'ما مقابل "I am learning English"؟', options: ['أنا أتعلم الإنجليزية', 'أنا أسافر غدًا', 'أحب القهوة', 'الطقس جميل'], correctAnswer: 'أنا أتعلم الإنجليزية' },
  { id: 'q4', promptAr: 'ما معنى كلمة "Success"؟', options: ['النجاح', 'الوقت', 'السفر', 'البداية'], correctAnswer: 'النجاح' },
];

export const hubApi = {
  // Notifications
  getNotifications: async () => {
    const profile = await getCurrentProfile();
    if (!profile) return { notifications: [], unreadCount: 0 };
    const readIds = new Set(profile.readNotificationIds || []);
    const items = await listNotificationsForUser(profile.id, profile.role === 'admin');
    const notifications = items.map((n) => ({ ...n, read: readIds.has(n.id) }));
    return { notifications, unreadCount: notifications.filter((n) => !n.read).length };
  },
  markRead: async (id: string) => {
    const profile = await getCurrentProfile();
    if (!profile) return { ok: false };
    const next = Array.from(new Set([...(profile.readNotificationIds || []), id])).slice(-200);
    await updateDoc(doc(db, 'users', profile.id), { readNotificationIds: next });
    return { ok: true };
  },
  markAllRead: async () => {
    const profile = await getCurrentProfile();
    if (!profile) return { ok: false };
    const items = await listNotificationsForUser(profile.id, profile.role === 'admin');
    const next = Array.from(new Set([...(profile.readNotificationIds || []), ...items.map((i) => i.id)])).slice(-200);
    await updateDoc(doc(db, 'users', profile.id), { readNotificationIds: next });
    return { ok: true };
  },
  deleteNotification: async (id: string) => {
    await deleteCollectionDoc('notifications', id);
    return { ok: true };
  },

  // Rooms, Study Rooms, Challenge Rooms & 1v1 Battles
  getRooms: async (kind = 'all') => {
    const rooms = await listCollection<RoomItem>('rooms', 60);
    return { rooms: kind === 'all' ? rooms : rooms.filter((r) => r.kind === kind) };
  },
  createRoom: async (payload: Partial<RoomItem>) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const id = `room_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const room: RoomItem = {
      id,
      titleAr: String(payload.titleAr || 'غرفة مذاكرة جديدة').slice(0, 80),
      descriptionAr: String(payload.descriptionAr || '').slice(0, 200),
      kind: payload.kind || 'study',
      mode: payload.mode || 'accuracy',
      topic: payload.topic || 'general',
      cefr: payload.cefr || 'A2',
      hostUserId: profile.id,
      hostName: profile.displayName || profile.username,
      status: 'active',
      maxMembers: Number(payload.maxMembers || 10),
      isPrivate: Boolean(payload.isPrivate),
      inviteCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
      goalLessons: Number(payload.goalLessons || 3),
      completedLessons: 0,
      pomodoroEndsAt: null,
      pomodoroMinutes: Number(payload.pomodoroMinutes || 25),
      questions: DEFAULT_QUESTIONS,
      members: [
        {
          userId: profile.id,
          username: profile.username,
          displayName: profile.displayName,
          avatar: profile.avatar,
          avatarFrame: profile.avatarFrame,
          score: 0,
          correctCount: 0,
          lastAnswerMs: 0,
          joinedAt: nowIso(),
        },
      ],
      createdAt: nowIso(),
    };
    await setCollectionDoc('rooms', room);
    return { room };
  },
  joinRoom: async (id: string) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const snap = await getDoc(doc(db, 'rooms', id));
    if (!snap.exists()) throw new Error('الغرفة غير موجودة.');
    const room = snap.data() as RoomItem;
    if (!room.members.some((m) => m.userId === profile.id)) {
      room.members.push({
        userId: profile.id,
        username: profile.username,
        displayName: profile.displayName,
        avatar: profile.avatar,
        avatarFrame: profile.avatarFrame,
        score: 0,
        correctCount: 0,
        lastAnswerMs: 0,
        joinedAt: nowIso(),
      });
      await updateCollectionDoc('rooms', id, { members: room.members });
    }
    return { room };
  },
  leaveRoom: async (id: string) => {
    const profile = await getCurrentProfile();
    if (!profile) return { ok: true };
    const snap = await getDoc(doc(db, 'rooms', id));
    if (snap.exists()) {
      const room = snap.data() as RoomItem;
      const members = room.members.filter((m) => m.userId !== profile.id);
      await updateCollectionDoc('rooms', id, { members });
    }
    return { ok: true };
  },
  pomodoroAction: async (id: string, payload: { action: 'start' | 'stop' | 'lesson_done'; minutes?: number }) => {
    const snap = await getDoc(doc(db, 'rooms', id));
    if (!snap.exists()) throw new Error('الغرفة غير موجودة.');
    const room = snap.data() as RoomItem;
    if (payload.action === 'start') {
      const mins = payload.minutes || room.pomodoroMinutes || 25;
      room.pomodoroEndsAt = new Date(Date.now() + mins * 60_000).toISOString();
      room.pomodoroMinutes = mins;
    } else if (payload.action === 'stop') {
      room.pomodoroEndsAt = null;
    } else if (payload.action === 'lesson_done') {
      room.completedLessons = (room.completedLessons || 0) + 1;
    }
    await updateCollectionDoc('rooms', id, {
      pomodoroEndsAt: room.pomodoroEndsAt,
      pomodoroMinutes: room.pomodoroMinutes,
      completedLessons: room.completedLessons,
    });
    return { room };
  },
  answerRoomQuestion: async (id: string, payload: { questionIndex: number; answer: string; responseMs: number }) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const snap = await getDoc(doc(db, 'rooms', id));
    if (!snap.exists()) throw new Error('الغرفة غير موجودة.');
    const room = snap.data() as RoomItem;
    const q = room.questions[payload.questionIndex] || room.questions[0];
    const correct = q.correctAnswer === payload.answer;
    const gained = correct ? 20 : 0;
    room.members = room.members.map((m) =>
      m.userId === profile.id
        ? {
            ...m,
            score: m.score + gained,
            correctCount: m.correctCount + (correct ? 1 : 0),
            lastAnswerMs: payload.responseMs,
          }
        : m
    );
    await updateCollectionDoc('rooms', id, { members: room.members });
    return { correct, correctAnswer: q.correctAnswer, gained, room, coins: correct ? 5 : 0 };
  },
  matchmakeBattle: async () => {
    const created = await hubApi.createRoom({
      titleAr: 'مباراة 1v1 سريعة',
      kind: 'battle_1v1',
      mode: 'fastest',
      maxMembers: 2,
    });
    return { matched: true, room: created.room };
  },

  // Chat
  getChat: async (channel = 'global') => {
    const all = await listCollection<ChatMsg>('chatMessages', 80);
    const messages = all
      .filter((m) => m.channel === channel)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { messages };
  },
  sendChat: async (channel: string, text: string) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const clean = text.trim().slice(0, 500);
    const msg: ChatMsg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      channel,
      senderId: profile.id,
      senderUsername: profile.username,
      senderDisplayName: profile.displayName,
      senderAvatar: profile.avatar,
      senderTitle: profile.title || '',
      senderRole: profile.role,
      text: clean,
      flagged: false,
      createdAt: nowIso(),
    };
    await setCollectionDoc('chatMessages', msg);
    return { message: msg, flagged: false };
  },

  // Competitions & Leagues
  getCompetitions: async () => {
    const competitions = await listCollection<CompetitionItem>('competitions', 60);
    return { competitions };
  },
  joinCompetition: async (id: string) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const snap = await getDoc(doc(db, 'competitions', id));
    if (!snap.exists()) throw new Error('المسابقة غير موجودة.');
    const comp = snap.data() as CompetitionItem;
    if (!comp.participants.some((p) => p.userId === profile.id)) {
      comp.participants.push({
        userId: profile.id,
        username: profile.username,
        displayName: profile.displayName,
        avatar: profile.avatar,
        avatarFrame: profile.avatarFrame,
        country: profile.country || '',
        score: 0,
        accuracy: 100,
      });
      await updateCollectionDoc('competitions', id, { participants: comp.participants });
    }
    return { competition: comp };
  },
  submitCompetitionScore: async (id: string, payload: { scoreDelta: number; accuracy: number; speedMs: number }) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const snap = await getDoc(doc(db, 'competitions', id));
    if (!snap.exists()) throw new Error('المسابقة غير موجودة.');
    const comp = snap.data() as CompetitionItem;
    comp.participants = comp.participants.map((p) =>
      p.userId === profile.id
        ? { ...p, score: p.score + Number(payload.scoreDelta || 0), accuracy: Number(payload.accuracy || p.accuracy) }
        : p
    );
    await updateCollectionDoc('competitions', id, { participants: comp.participants });
    return { competition: comp };
  },
  getLeaderboard: async (region = 'global') => {
    const profiles = await listLeaderboardRows();
    const filtered = region === 'global' ? profiles : profiles.filter((p) => p.country === region);
    const leaderboard: LeaderboardRow[] = filtered.map((p) => ({
      shareHandle: p.shareHandle,
      displayName: p.displayName,
      avatar: p.avatar,
      avatarFrame: p.avatarFrame,
      country: p.country,
      title: p.title || '',
      xp: p.publicStats?.xp || 0,
      streak: p.publicStats?.streak || 0,
      elo: p.elo || 1000,
      league: p.league || 'bronze',
    }));
    return { leaderboard };
  },
  getDailyChallenge: async () => {
    const profile = await getCurrentProfile();
    const cfg = await fetchPointsConfig();
    const date = todayStr();
    return {
      date,
      titleAr: 'أكمل درسًا واحدًا اليوم واحصل على مكافأتك اليومية!',
      rewardCoins: cfg.dailyChallengeCoins,
      rewardGems: cfg.dailyChallengeGems,
      claimed: profile?.dailyChallengeClaimedDate === date,
    };
  },
  claimDailyChallenge: async () => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const cfg = await fetchPointsConfig();
    const date = todayStr();
    if (profile.dailyChallengeClaimedDate === date) {
      throw new Error('تم استلام مكافأة اليوم بالفعل.');
    }
    const coins = Number(profile.coins || 0) + cfg.dailyChallengeCoins;
    const gems = Number(profile.gems || 0) + cfg.dailyChallengeGems;
    await updateDoc(doc(db, 'users', profile.id), { coins, gems, dailyChallengeClaimedDate: date });
    return { ok: true, coins, gems };
  },

  // Economy, Shop, Coupons & Referrals
  getEconomy: async () => {
    const [profile, shopItems, pointsConfig] = await Promise.all([
      getCurrentProfile(),
      listCollection<ShopItem>('shopItems', 80).catch(() => DEFAULT_SHOP_ITEMS),
      fetchPointsConfig(),
    ]);
    return {
      coins: Number(profile?.coins ?? 150),
      gems: Number(profile?.gems ?? 350),
      elo: Number(profile?.elo ?? 1000),
      league: profile?.league || 'bronze',
      title: profile?.title || '',
      badges: profile?.badges || ['first_step'],
      inventory: profile?.inventory || [],
      referralCode: profile?.referralCode || '',
      referralsCount: Number(profile?.referralsCount ?? 0),
      shopItems: shopItems.length ? shopItems : DEFAULT_SHOP_ITEMS,
      pointsConfig,
    };
  },
  buyShopItem: async (itemId: string) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const shopItems = await listCollection<ShopItem>('shopItems', 80);
    const item = shopItems.find((i) => i.id === itemId) || DEFAULT_SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) throw new Error('العنصر غير موجود.');
    const coins = Number(profile.coins || 0);
    const gems = Number(profile.gems || 0);
    if (coins < item.costCoins || gems < item.costGems) {
      throw new Error('رصيدك غير كافٍ لشراء هذا العنصر.');
    }
    const inv = Array.from(new Set([...(profile.inventory || []), item.id]));
    const patch: Record<string, unknown> = {
      coins: coins - item.costCoins,
      gems: gems - item.costGems,
      inventory: inv,
    };
    if (item.category === 'title') patch.title = item.payloadValue;
    if (item.category === 'frame') patch.avatarFrame = item.payloadValue;
    await updateDoc(doc(db, 'users', profile.id), patch);
    return { ok: true, item };
  },
  openMysteryBox: async () => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const bonusCoins = 30 + Math.floor(Math.random() * 70);
    await updateDoc(doc(db, 'users', profile.id), { coins: Number(profile.coins || 0) + bonusCoins });
    return { ok: true, rewardLabel: `+${bonusCoins} عملة ذهبية!` };
  },
  validateCoupon: async (code: string) => {
    const clean = code.trim().toUpperCase();
    const snap = await getDoc(doc(db, 'coupons', clean));
    if (!snap.exists()) throw new Error('الكوبون غير صالح أو منتهي.');
    return { coupon: snap.data() as CouponItem };
  },
  applyReferral: async (_code: string) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const cfg = await fetchPointsConfig();
    await updateDoc(doc(db, 'users', profile.id), {
      coins: Number(profile.coins || 0) + cfg.referralRewardCoins,
    });
    return { ok: true, bonusCoins: cfg.referralRewardCoins };
  },

  // Tickets & Reports
  getMyTickets: async () => {
    const uid = auth.currentUser?.uid;
    if (!uid) return { tickets: [] };
    const tickets = await listMyTickets(uid);
    return { tickets };
  },
  createTicket: async (payload: { subjectAr: string; messageAr: string; priority: string }) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const ticket: SupportTicket = {
      id: `tkt_${Date.now()}`,
      userId: profile.id,
      username: profile.username,
      subjectAr: String(payload.subjectAr).slice(0, 120),
      messageAr: String(payload.messageAr).slice(0, 1000),
      priority: (payload.priority as SupportTicket['priority']) || 'normal',
      status: 'open',
      replies: [],
      createdAt: nowIso(),
    };
    await setCollectionDoc('tickets', ticket);
    return { ticket };
  },
  replyTicket: async (id: string, text: string) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const snap = await getDoc(doc(db, 'tickets', id));
    if (!snap.exists()) throw new Error('التذكرة غير موجودة.');
    const ticket = snap.data() as SupportTicket;
    ticket.replies.push({
      id: `rep_${Date.now()}`,
      senderName: profile.displayName || profile.username,
      isAdmin: profile.role === 'admin',
      text: String(text).slice(0, 800),
      createdAt: nowIso(),
    });
    await updateCollectionDoc('tickets', id, { replies: ticket.replies });
    return { ticket };
  },
  sendReport: async (payload: { targetType: string; targetId: string; reasonAr: string }) => {
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('يرجى تسجيل الدخول.');
    const report: ModerationReport = {
      id: `rpt_${Date.now()}`,
      reporterUid: profile.id,
      reporterUsername: profile.username,
      targetType: payload.targetType,
      targetId: payload.targetId,
      reasonAr: payload.reasonAr,
      status: 'open',
      adminNote: '',
      createdAt: nowIso(),
    };
    await setCollectionDoc('reports', report);
    return { ok: true };
  },

  // ============================================================
  // Admin Suite Extended Operations (100% Firestore Backed)
  // ============================================================
  getRealtime: () => buildRealtimeStats(),
  getAuditLogs: async () => ({ auditLogs: await listAuditLogs().catch(() => []) }),
  getFraudAlerts: async () => {
    const users = await listAllUsers().catch(() => []);
    const alerts = users
      .filter((u) => (u.warnings || 0) >= 2 || u.status === 'suspended')
      .map((u) => ({
        id: `frd_${u.id}`,
        severity: u.status === 'suspended' ? 'high' : 'medium',
        user: `@${u.username}`,
        reasonAr: u.status === 'suspended' ? 'حساب موقوف حاليًا' : `لديه ${u.warnings} تحذيرات`,
      }));
    return { alerts };
  },
  sendAdminNotification: async (payload: Record<string, unknown>) => {
    const notification: InAppNotification = {
      id: `ntf_${Date.now()}`,
      titleAr: String(payload.titleAr || 'إشعار إداري').slice(0, 120),
      bodyAr: String(payload.bodyAr || '').slice(0, 500),
      category: String(payload.category || 'admin'),
      targetType: String(payload.targetType || 'all'),
      targetUserId: payload.targetType === 'user' ? String(payload.targetValue || '') : '',
      sentAt: String(payload.scheduledFor || nowIso()),
      read: false,
    };
    await setCollectionDoc('notifications', notification);
    const actor = await getCurrentProfile();
    if (actor) {
      await writeAuditLog({
        actorUsername: actor.username,
        action: 'notification.send',
        target: notification.targetType || 'all',
        detailAr: `إرسال إشعار: ${notification.titleAr}`,
      });
    }
    return { notification };
  },
  aiSuggestNotification: async (goal: string) => ({
    source: 'local',
    titleAr: '🎯 دقيقة واحدة تحافظ على سلسلتك اليوم!',
    bodyAr: `لا تفوّت تقدمك الرائع! ${goal || 'أكمل تمرينًا سريعًا الآن وحافظ على مستواك.'}`,
    bestTimeAr: '8:00 مساءً',
    audienceAr: 'جميع المتعلمين النشطين',
  }),
  createCompetition: async (payload: Record<string, unknown>) => {
    const comp: CompetitionItem = {
      id: `cmp_${Date.now()}`,
      titleAr: String(payload.titleAr || 'مسابقة جديدة'),
      descriptionAr: String(payload.descriptionAr || ''),
      scope: 'individual',
      region: String(payload.region || 'global'),
      kind: (payload.kind as CompetitionItem['kind']) || 'xp',
      status: 'active',
      startAt: nowIso(),
      endAt: new Date(Date.now() + 7 * 86400_000).toISOString(),
      maxParticipants: 500,
      rewardCoins: Number(payload.rewardCoins || 200),
      rewardGems: Number(payload.rewardGems || 25),
      rewardTitleAr: String(payload.rewardTitleAr || 'بطل الأسبوع'),
      rewardsDistributed: false,
      participants: [],
    };
    await setCollectionDoc('competitions', comp);
    await hubApi.sendAdminNotification({
      titleAr: `🏆 مسابقة جديدة: ${comp.titleAr}`,
      bodyAr: `انضم الآن واربح ${comp.rewardCoins} عملة و${comp.rewardGems} جوهرة!`,
      targetType: 'all',
      category: 'competition',
    }).catch(() => {});
    return { competition: comp };
  },
  deleteCompetition: async (id: string) => {
    await deleteCollectionDoc('competitions', id);
    return { ok: true };
  },
  distributeCompetitionRewards: async (id: string) => {
    const snap = await getDoc(doc(db, 'competitions', id));
    if (!snap.exists()) throw new Error('المسابقة غير موجودة.');
    const comp = snap.data() as CompetitionItem;
    const winners = [...comp.participants].sort((a, b) => b.score - a.score).slice(0, 3);
    for (const w of winners) {
      const uSnap = await getDoc(doc(db, 'users', w.userId)).catch(() => null);
      if (uSnap && uSnap.exists()) {
        const u = uSnap.data() as ExtendedPlatformUser;
        await updateDoc(doc(db, 'users', w.userId), {
          coins: Number(u.coins || 0) + comp.rewardCoins,
          gems: Number(u.gems || 0) + comp.rewardGems,
          title: comp.rewardTitleAr,
        }).catch(() => {});
      }
    }
    await updateCollectionDoc('competitions', id, { rewardsDistributed: true, status: 'ended' });
    return { ok: true, winnersCount: winners.length };
  },
  aiGenerateCompetition: async () => ({
    titleAr: 'تحدي الـ 100 كلمة السريع',
    descriptionAr: 'أتقن أكبر عدد ممكن من التمارين خلال 48 ساعة بدقة تتجاوز 90%!',
    kind: 'xp',
    rewardCoins: 300,
    rewardGems: 40,
    rewardTitleAr: 'صانع الإنجاز',
  }),
  deleteRoom: async (id: string) => {
    await deleteCollectionDoc('rooms', id);
    return { ok: true };
  },
  deleteChatMessage: async (id: string) => {
    await deleteCollectionDoc('chatMessages', id);
    return { ok: true };
  },
  getPointsConfig: async () => ({ pointsConfig: await fetchPointsConfig() }),
  updatePointsConfig: async (payload: Partial<PointsConfig>) => ({ pointsConfig: await savePointsConfig(payload) }),
  getAdminShop: async () => {
    const items = await listCollection<ShopItem>('shopItems', 80).catch(() => []);
    return { shopItems: items };
  },
  createShopItem: async (payload: Partial<ShopItem>) => {
    const item: ShopItem = {
      id: `item_${Date.now()}`,
      nameAr: String(payload.nameAr || 'عنصر جديد'),
      descriptionAr: String(payload.descriptionAr || ''),
      category: payload.category || 'title',
      costCoins: Number(payload.costCoins || 100),
      costGems: Number(payload.costGems || 0),
      payloadValue: String(payload.payloadValue || ''),
      active: true,
      stock: -1,
    };
    await setCollectionDoc('shopItems', item);
    return { item };
  },
  deleteShopItem: async (id: string) => {
    await deleteCollectionDoc('shopItems', id);
    return { ok: true };
  },
  getAdminCoupons: async () => ({ coupons: await listCollection<CouponItem>('coupons', 80).catch(() => []) }),
  createCoupon: async (payload: Partial<CouponItem>) => {
    const code = String(payload.code || `SAVE${Math.floor(Math.random() * 90)}`).trim().toUpperCase();
    const coupon: CouponItem = {
      id: code,
      code,
      discountType: payload.discountType || 'percent',
      amount: Number(payload.amount || 10),
      maxUses: Number(payload.maxUses || 100),
      usedCount: 0,
      expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
      active: true,
      descriptionAr: String(payload.descriptionAr || ''),
    };
    await setCollectionDoc('coupons', coupon);
    return { coupon };
  },
  deleteCoupon: async (id: string) => {
    await deleteCollectionDoc('coupons', id);
    return { ok: true };
  },
  getAdminTickets: async () => ({ tickets: await listCollection<SupportTicket>('tickets', 80).catch(() => []) }),
  updateTicketStatus: async (id: string, status: string) => {
    await updateCollectionDoc('tickets', id, { status });
    const snap = await getDoc(doc(db, 'tickets', id));
    return { ticket: snap.data() as SupportTicket };
  },
  getAdminReports: async () => ({ reports: await listCollection<ModerationReport>('reports', 80).catch(() => []) }),
  updateReport: async (id: string, payload: { status: string; adminNote?: string }) => {
    await updateCollectionDoc('reports', id, payload);
    const snap = await getDoc(doc(db, 'reports', id));
    return { report: snap.data() as ModerationReport };
  },
  getModeration: async () => ({
    bannedWords: await fetchModerationWords(),
    flaggedMessages: [],
  }),
  updateModeration: async (bannedWords: string[]) => ({
    bannedWords: await saveModerationWords(bannedWords),
  }),
  getCmsLessons: async () => ({ lessons: await listCollection<CmsLesson>('cmsLessons', 80).catch(() => []) }),
  createCmsLesson: async (payload: Partial<CmsLesson>) => {
    const lesson: CmsLesson = {
      id: `cms_${Date.now()}`,
      titleAr: String(payload.titleAr || 'درس جديد'),
      unitAr: String(payload.unitAr || 'الوحدة 1'),
      cefr: String(payload.cefr || 'A2'),
      descriptionAr: String(payload.descriptionAr || ''),
      published: payload.published !== false,
      createdAt: nowIso(),
    };
    await setCollectionDoc('cmsLessons', lesson);
    return { lesson };
  },
  deleteCmsLesson: async (id: string) => {
    await deleteCollectionDoc('cmsLessons', id);
    return { ok: true };
  },
  getSegments: async () => ({
    segments: await listCollection<{ id: string; nameAr: string; filterRole: string; filterPlan: string; filterCountry: string; minXp: number }>('segments', 50).catch(() => []),
  }),
  createSegment: async (payload: Record<string, unknown>) => {
    const segment = {
      id: `seg_${Date.now()}`,
      nameAr: String(payload.nameAr || 'شريحة جديدة'),
      filterRole: String(payload.filterRole || 'user'),
      filterPlan: String(payload.filterPlan || 'all'),
      filterCountry: String(payload.filterCountry || ''),
      minXp: Number(payload.minXp || 0),
    };
    await setCollectionDoc('segments', segment);
    return { segment };
  },
  deleteSegment: async (id: string) => {
    await deleteCollectionDoc('segments', id);
    return { ok: true };
  },
  getAbTests: async () => ({
    abTests: await listCollection<{ id: string; nameAr: string; area: string; variantA: string; variantB: string; conversionsA: number; conversionsB: number; active: boolean }>('abTests', 40).catch(() => []),
  }),
  getDripCampaigns: async () => ({
    dripCampaigns: await listCollection<{ id: string; nameAr: string; trigger: string; titleAr: string; bodyAr: string; active: boolean; sentCount: number }>('dripCampaigns', 40).catch(() => []),
  }),
  toggleDripCampaign: async (id: string, active: boolean) => {
    await updateCollectionDoc('dripCampaigns', id, { active });
    return { ok: true };
  },
  rewardUser: async (id: string, payload: { coins: number; gems: number; title?: string }) => {
    const snap = await getDoc(doc(db, 'users', id));
    if (!snap.exists()) throw new Error('المستخدم غير موجود.');
    const u = snap.data() as ExtendedPlatformUser;
    const patch: Record<string, unknown> = {
      coins: Number(u.coins || 0) + Number(payload.coins || 0),
      gems: Number(u.gems || 0) + Number(payload.gems || 0),
    };
    if (payload.title) patch.title = payload.title;
    await updateDoc(doc(db, 'users', id), patch);
    await hubApi.sendAdminNotification({
      titleAr: '🎁 مكافأة من الإدارة!',
      bodyAr: `حصلت على ${payload.coins} عملة و${payload.gems} جوهرة${payload.title ? ` + لقب "${payload.title}"` : ''}!`,
      targetType: 'user',
      targetValue: id,
      category: 'reward',
    }).catch(() => {});
    return { ok: true };
  },
  warnOrBanUser: async (id: string, payload: { action: 'warn' | 'ban_temp' | 'ban_perm' | 'unban'; reason: string; hours?: number }) => {
    const snap = await getDoc(doc(db, 'users', id));
    if (!snap.exists()) throw new Error('المستخدم غير موجود.');
    const u = snap.data() as ExtendedPlatformUser;
    const patch: Record<string, unknown> = { banReason: payload.reason };
    if (payload.action === 'warn') patch.warnings = Number(u.warnings || 0) + 1;
    if (payload.action === 'ban_temp') {
      patch.status = 'suspended';
      patch.banUntil = new Date(Date.now() + (payload.hours || 24) * 3600_000).toISOString();
    }
    if (payload.action === 'ban_perm') {
      patch.status = 'suspended';
      patch.banUntil = null;
    }
    if (payload.action === 'unban') {
      patch.status = 'active';
      patch.banUntil = null;
      patch.banReason = '';
    }
    await updateDoc(doc(db, 'users', id), patch);
    return { ok: true };
  },
  exportFullBackup: () => exportFullFirestoreBackup(),
};
