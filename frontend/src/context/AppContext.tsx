import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApplicationStatus, AvailabilitySlot, Competition, ConfirmationState, JudgeAssignment,
  OrganizerApplication, ParticipantApplication, ReplacementCandidate, RoleName, ScreenId, UserProfile, UserRole,
  CompetitionNotification,
} from '../types/tournament';

type Bootstrap = {
  csrf: string; demoMode: boolean; userRole: UserRole | null; organizerName: string;
  profile: UserProfile; competitions: Competition[]; participantApplications: ParticipantApplication[];
  organizerApplications: OrganizerApplication[]; canChange: boolean; externalAdvice: boolean;
};
type Game = {
  id: string; panel: string; slot: string; required: number; available: number;
  eligible: string[]; main: string[]; reserve: string | null; reserveMissing: boolean;
  manualMain: string[]; manualReserve: string | null;
  responses: Record<string, ConfirmationState>;
  review: Record<string, {key: string; reminderSentAt: string} | null>;
};
type Insight = {
  applicationId: string | null; applicationName: string; main: number; reserve: number;
  game: string | null; gameId?: string | null; risk: {game: string; remaining: number} | null;
};
type Schedule = {
  games: Game[]; approved: boolean; hasSaved: boolean; ratings: Record<string, number>;
  insight: Insight | null; analysisError: string; notice: string;
  actions: {game: string; key: string; role: string; choice: string | null; problem: string; aiAction?: string; aiOption?: string; fallback: string; error?: string;
            options: {key: string; email: string; name: string; text: string; basis: string; reason?: string}[]}[];
};
type Submission = {
  competitionId: string; role: RoleName; slots: string[]; partnerName?: string; playerToSecond?: string;
  additionalInfo?: string; editingApplicationId?: string; profile: UserProfile;
};
type Summary = {applicationId: string; competitionTitle: string; role: RoleName; detailsText: string; email: string};
type Position = {game: Game; index: number; reserve: boolean; email?: string};

const blankProfile: UserProfile = {
  firstName: '', lastName: '', middleName: '', email: '', phone: '', country: '', city: '',
  club: '', position: '', company: '',
};
const roleCodes: Record<RoleName, string> = {
  Игрок: 'Player', 'Игрок (пара)': 'Player', Секундант: 'Adviser', Судья: 'Voter', Зритель: 'Viewer',
};

async function request<T>(url: string, csrf?: string, data?: URLSearchParams): Promise<T> {
  const response = await fetch(url, {
    method: data ? 'POST' : 'GET',
    headers: {Accept: 'application/json', ...(data ? {'X-CSRFToken': csrf || ''} : {})},
    body: data, cache: 'no-store',
  });
  const json = response.headers.get('content-type')?.includes('application/json');
  if (!response.ok) {
    const content = json ? (await response.json()).error : response.status === 400 ? await response.text() : '';
    throw new Error(content || (response.status === 403 ? 'Недостаточно прав для этого действия.' : 'Сервис не выполнил запрос.'));
  }
  return (json ? await response.json() : {}) as T;
}

function useLiveState() {
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null);
  const [loadError, setLoadError] = useState('');
  const [currentScreen, setCurrentScreen] = useState<ScreenId>('login');
  const [selectedCompetitionId, setSelectedCompetitionId] = useState('');
  const [registrationDraft, setRegistrationDraft] = useState<{competitionId: string; editingApplicationId?: string}>({competitionId: ''});
  const [selectedApplicationId, setSelectedApplicationId] = useState<string | null>(null);
  const [selectedOrganizerCompId, setSelectedOrganizerCompId] = useState('');
  const [selectedSlotByComp, setSelectedSlotByComp] = useState<Record<string, string>>({});
  const [selectedJudgeId, setSelectedJudgeId] = useState('');
  const [schedules, setSchedules] = useState<Record<string, Schedule>>({});
  const [lastSubmitted, setLastSubmitted] = useState<Summary | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pendingRequest = useRef(false);

  const refresh = async () => {
    const state = await request<Bootstrap>('/demo/state/');
    setBootstrap(state);
    return state;
  };
  const showToast = (message: string) => {
    setToastMessage(message);
    window.setTimeout(() => setToastMessage(previous => previous === message ? null : previous), 5500);
  };
  const navigate = (screen: ScreenId) => {
    setCurrentScreen(screen);
    window.scrollTo({top: 0});
  };
  const send = <T,>(url: string, values: Record<string, string> | URLSearchParams) =>
    request<T>(url, bootstrap?.csrf, new URLSearchParams(values));

  const perform = async (action: () => Promise<void>) => {
    if (pendingRequest.current) return;
    pendingRequest.current = true;
    setBusy(true);
    try { await action(); }
    catch (error) { showToast(error instanceof Error ? error.message : 'Действие не выполнено.'); }
    finally { pendingRequest.current = false; setBusy(false); }
  };

  const scheduleURL = (id: string) => `/organizer/?competition=${encodeURIComponent(id)}`;
  const updateSchedule = async (id: string) => {
    const state = await request<Schedule>(scheduleURL(id));
    if (!Array.isArray(state.games)) throw new Error('Расписание недоступно. Проверьте вход организатора.');
    setSchedules(previous => ({...previous, [id]: state}));
    return state;
  };
  useEffect(() => {
    let alive = true;
    request<Bootstrap>('/demo/state/').then(state => {
      if (!alive) return;
      setBootstrap(state);
      if (state.userRole) navigate(state.userRole === 'organizer' ? 'organizer-competitions' : 'competitions');
      if (state.userRole === 'organizer' && state.demoMode) {
        for (const competition of state.competitions) updateSchedule(competition.id).catch(() => undefined);
      }
    }).catch(() => { if (alive) setLoadError('Не удалось загрузить данные USN.'); });
    return () => { alive = false; };
  }, []);

  const [emailCodeRequested, setEmailCodeRequested] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const authenticate = (email: string, code = '') => perform(async () => {
    if (bootstrap?.demoMode) {
      await send('/demo/enter/', {email});
    } else {
      const result = await send<{verified: boolean; message: string}>('/verify-email/', {email, code});
      if (!result.verified) {
        setEmailCodeRequested(true);
        setAuthMessage(result.message);
        return;
      }
    }
    await refresh();
    setEmailCodeRequested(false);
    setAuthMessage('');
    navigate('competitions');
  });
  const authenticateOrganizer = (username: string, password: string) => perform(async () => {
    await send('/demo/organizer-login/', {username, password});
    const state = await refresh();
    navigate('organizer-competitions');
    if (state.demoMode) {
      for (const competition of state.competitions) updateSchedule(competition.id).catch(() => undefined);
    }
  });
  const logout = () => perform(async () => {
    await send('/demo/logout/', {});
    setSchedules({});
    setLastSubmitted(null);
    await refresh();
    navigate('login');
  });
  const openCompetitionDetail = (id: string) => {
    setSelectedCompetitionId(id);
    navigate('competition-detail');
  };
  const startRegistration = (id: string, editingAppId?: string) => {
    if (editingAppId && !bootstrap?.participantApplications.some(app => app.id === editingAppId && app.status === 'На рассмотрении' && app.deadlineOpen)) {
      return showToast('Заявка уже обработана или регистрация закрыта.');
    }
    setSelectedCompetitionId(id);
    setRegistrationDraft({competitionId: id, editingApplicationId: editingAppId});
    navigate('registration-form');
  };
  const openApplicationDetail = (id: string) => {
    setSelectedApplicationId(id);
    navigate('application-detail');
  };
  const submitApplication = (payload: Submission) => perform(async () => {
    const candidate = payload.profile;
    const values = new URLSearchParams({
      role: roleCodes[payload.role], email: candidate.email, first_name: candidate.firstName, last_name: candidate.lastName,
      country: candidate.country, city: candidate.city, club: candidate.club, position: candidate.position,
      company: candidate.company, team_partner_email: payload.partnerName ?? '',
      advised_player_email: payload.playerToSecond ?? '', about: payload.additionalInfo ?? '',
      middle_name: candidate.middleName, phone: candidate.phone,
      consent_personal_data: 'on', consent_photo_video: 'on',
    });
    for (const slot of payload.slots) values.append('judge_slot_ids', slot);
    const {application} = await send<{application: ParticipantApplication}>(
      `/competition/${encodeURIComponent(payload.competitionId)}/register/${payload.editingApplicationId ? payload.editingApplicationId + '/' : ''}`,
      payload.editingApplicationId ? {about: payload.additionalInfo ?? ''} : values);
    if (!application) throw new Error('Войдите на платформу снова и повторите отправку.');
    if (payload.editingApplicationId) {
      await refresh();
      setSelectedApplicationId(application.id);
      navigate('application-detail');
      showToast('Изменения сохранены.');
      return;
    }
    setSelectedApplicationId(application.id);
    setLastSubmitted({
      applicationId: application.id, competitionTitle: application.competitionTitle, role: application.role,
      detailsText: application.slots.join(', ') || application.partnerName || application.playerToSecond || 'Участие в турнире',
      email: application.profileSnapshot.email,
    });
    navigate('registration-confirmation');
    await refresh();
  });
  const withdrawParticipantApplication = (id: string) => perform(async () => {
    await send(`/applications/${id}/cancel/`, {});
    await refresh();
    navigate('my-applications');
    showToast('Заявка отозвана.');
  });
  const respondToJudgeSchedule = (id: string, decision: 'Подтверждено' | 'Отказ', key?: string) => perform(async () => {
    const application = bootstrap?.participantApplications.find(item => item.id === id);
    const assignment = key ?? application?.judgeSchedule?.key;
    if (!assignment) return;
    await send(`/applications/${id}/assignment-response/`, {
      assignment, decision: decision === 'Подтверждено' ? 'confirmed' : 'declined',
    });
    await refresh();
    showToast('Ответ сохранён.');
  });

  const openOrganizerCompetition = (id: string, screen: ScreenId = 'organizer-overview') => perform(async () => {
    await updateSchedule(id);
    setSelectedOrganizerCompId(id);
    navigate(screen);
  });
  const updateOrganizerApplicationStatus = (id: string, status: ApplicationStatus) => perform(async () => {
    const application = bootstrap?.organizerApplications.find(item => item.id === id);
    if (!application || !['Принята', 'Отклонена'].includes(status)) return;
    await send(`/organizer/applications/${id}/decide/`, {status: status === 'Принята' ? 'approved' : 'rejected'});
    await refresh();
    await updateSchedule(application.competitionId);
    showToast(status === 'Принята' ? 'Заявка одобрена.' : 'Заявка отклонена.');
  });
  const postSchedule = async (id: string, values: URLSearchParams | Record<string, string>) => {
    const response = await send<Schedule>(scheduleURL(id), values);
    if (!Array.isArray(response.games)) throw new Error('Войдите как организатор и повторите действие.');
    setSchedules(previous => ({...previous, [id]: response}));
    return response;
  };
  const scheduleAction = (id: string, action: 'rebuild' | 'approve') => perform(async () => {
    if (action === 'rebuild' && schedules[id]?.hasSaved &&
        !window.confirm('Пересчитать автоматические назначения? Ручные назначения сохранятся.')) return;
    await postSchedule(id, {schedule_action: action, confirm_rebuild: 'yes'});
    showToast(action === 'rebuild' ? 'Черновик пересчитан. Ручные назначения сохранены. Судьи могут ответить в заявках.' : 'Состав утверждён. Судьи могут ответить в своих заявках.');
  });
  const askAI = (id: string) => perform(async () => {
    const response = await postSchedule(id, {schedule_action: 'explain'});
    if (response.analysisError) showToast(response.analysisError);
  });
  const markContact = (id: string, caseKey: string, optionKey: string, clear: boolean) => perform(async () => {
    const result = await send<{choice: string | null}>(scheduleURL(id), {case: caseKey, [clear ? 'clear_choice' : 'choice']: optionKey});
    setSchedules(previous => ({...previous, [id]: {...previous[id],
      actions: previous[id].actions.map(action => action.key === caseKey ? {...action, choice: result.choice} : action)}}));
  });

  useEffect(() => {
    if (!['my-applications', 'application-detail', 'confirmation-tracking', 'organizer-overview'].includes(currentScreen)) return;
    const timer = window.setInterval(() => {
      if (pendingRequest.current || document.hidden) return;
      if (['confirmation-tracking', 'organizer-overview'].includes(currentScreen) && selectedOrganizerCompId) {
        updateSchedule(selectedOrganizerCompId).catch(() => undefined);
      } else {
        refresh().catch(() => undefined);
      }
    }, 8000);
    return () => window.clearInterval(timer);
  }, [currentScreen, selectedOrganizerCompId]);

  const organizerApplications = bootstrap?.organizerApplications ?? [];
  const {competitions, judgeAssignments, availabilitySlots, replacementCandidates, positions, aiDraftStateByComp} =
    useMemo(() => {
      const positions = new Map<string, Position>();
      const judgeAssignments: JudgeAssignment[] = [];
      const availabilitySlots: AvailabilitySlot[] = [];
      const replacementCandidates: ReplacementCandidate[] = [];
      const states: Record<string, 'ready' | 'approved'> = {};
      const competitions = (bootstrap?.competitions ?? []).map(competition => {
        const schedule = schedules[competition.id];
        if (!schedule) return competition;
        states[competition.id] = schedule.approved ? 'approved' : 'ready';
        const applicants = organizerApplications.filter(application => application.competitionId === competition.id);
        const info = (email: string) => applicants.find(person => person.email.toLowerCase() === email.toLowerCase());
        const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(part => part[0]).join('');
        for (const email of new Set(schedule.games.flatMap(game => game.eligible))) {
          const person = info(email);
          const name = person?.applicantName || email;
          replacementCandidates.push({
            id: email, competitionId: competition.id, name, initials: initials(name), meta: person?.cityClub || email,
            detailLine: email, aiScore: schedule.ratings[email] ?? 0, roleExpertise: 0, finalsExpertise: 0,
            availableSlots: schedule.games.filter(game => game.eligible.includes(email)).map(game => game.slot),
            hasConflict: false,
          });
        }
        for (const game of schedule.games) {
          availabilitySlots.push({
            id: game.id, competitionId: competition.id, time: game.slot, subtitle: game.panel,
            available: game.available, required: game.required, judges: game.eligible.map(email => ({
              id: email, name: info(email)?.applicantName || email, cityClub: info(email)?.cityClub || '',
              experienceLabel: schedule.ratings[email] ? `Оценка ${schedule.ratings[email]}` : '',
              assignedPanel: game.main.includes(email) || game.reserve === email ? game.panel : undefined,
            })),
          });
          function addPosition(index: number, reserve: boolean, email?: string) {
            const id = `${competition.id}:${game.id}:${reserve ? 'r' : index}`;
            const person = email ? info(email) : undefined;
            const name = person?.applicantName || email || 'Свободное место';
            positions.set(id, {game, index, reserve, email});
            judgeAssignments.push({
              id, competitionId: competition.id, initials: email ? initials(name) : '', name,
              meta: person?.cityClub || email || '', panel: reserve ? `${game.panel} · резерв` : game.panel,
              slot: game.slot, availableSlots: email ? schedule.games.filter(g => g.eligible.includes(email)).map(g => g.slot) : [],
              aiScore: email ? schedule.ratings[email] ?? 0 : 0, roleExpertise: 0, finalsExpertise: 0,
              conflictLabel: email ? 'Доступность подтверждена заявкой' : 'Нужен судья', conflictTone: 'success',
              assignmentStatus: schedule.approved ? 'Утверждено' : 'Черновик',
              confirmationStatus: email ? game.responses[email] ?? 'Ожидает подтверждения' : 'Ожидает подтверждения',
              isUnfilledSlot: !email, isAiRecommended: false,
              manuallyAssigned: !!email && (reserve ? game.manualReserve === email : game.manualMain.includes(email)),
              reminderSentAt: email ? game.review[email]?.reminderSentAt : undefined,
              offered: Boolean(email && game.review[email]),
            });
          }
          for (let index = 0; index < game.required; index += 1) addPosition(index, false, game.main[index]);
          if (game.reserve || game.reserveMissing) addPosition(0, true, game.reserve ?? undefined);
        }
        return {...competition, panels: [...new Set(judgeAssignments
          .filter(assignment => assignment.competitionId === competition.id).map(assignment => assignment.panel))]};
      });
      return {competitions, judgeAssignments, availabilitySlots, replacementCandidates, positions, aiDraftStateByComp: states};
    }, [bootstrap, schedules]);

  const assignCandidateToAssignment = (assignmentId: string, email: string) => perform(async () => {
    const target = positions.get(assignmentId);
    const assignment = judgeAssignments.find(item => item.id === assignmentId);
    if (!target || !assignment) return;
    const {game, reserve, index} = target;
    if (!game.eligible.includes(email)) throw new Error('Судья не указал доступность для этой игры.');
    const main = [...game.main];
    if (!reserve) main[index] = email;
    const data = new URLSearchParams({schedule_action: 'edit', slot: game.id, reserve: (reserve ? email : game.reserve) || ''});
    for (const judge of main.filter(Boolean)) data.append('main', judge);
    await postSchedule(assignment.competitionId, data);
    showToast('Состав игры сохранён.');
  });
  const assignCandidateToPanelSlot = (id: string, panel: string, slot: string, email: string) => {
    const target = judgeAssignments.find(item => item.competitionId === id && item.panel === panel && item.slot === slot && item.isUnfilledSlot);
    if (target) return assignCandidateToAssignment(target.id, email);
    showToast('В составе игры нет свободной позиции. Выберите судью для замены.');
  };
  const updateJudgeAssignment = (assignmentId: string, panel: string, slot: string) => perform(async () => {
    const source = positions.get(assignmentId);
    const assignment = judgeAssignments.find(item => item.id === assignmentId);
    const target = judgeAssignments.find(item => item.competitionId === assignment?.competitionId &&
      item.panel === panel && item.slot === slot && item.isUnfilledSlot);
    if (!source?.email || !assignment || !target) throw new Error('Выберите свободную позицию в игре.');
    const destination = positions.get(target.id);
    if (!destination) return;
    await postSchedule(assignment.competitionId, {
      schedule_action: 'move', slot: source.game.id, destination: destination.game.id,
      email: source.email, reserve: destination.reserve ? 'yes' : '',
    });
    setSelectedJudgeId(target.id);
    showToast('Назначение перенесено.');
  });
  const notifications: CompetitionNotification[] = Object.entries(schedules).flatMap(([id, schedule]) => {
    const missing = schedule.games.filter(game => game.main.length < game.required || game.reserveMissing).length;
    return missing > 0 ? [{
      id: id + '-deficit', competitionId: id, tone: 'warning' as const, title: 'Есть незакрытые игры',
      description: `Проверьте состав и резерв. Игр с дефицитом: ${missing}.`,
      targetScreen: 'ai-judge-allocation' as const, actionLabel: 'Открыть распределение',
    }] : [];
  });
  const remind = async (id: string, values: Record<string, string>) => {
    const result = await send<{sent: number; failed: number; demo: boolean}>(
      `/demo/competitions/${encodeURIComponent(id)}/remind/`, values);
    await updateSchedule(id);
    const success = result.demo ? 'Тестовых писем сформировано' : 'Писем отправлено';
    showToast(`${success}: ${result.sent}.${result.failed ? ` Ошибок отправки: ${result.failed}.` : ''}`);
  };
  const sendIndividualReminder = (id: string) => perform(async () => {
    const position = positions.get(id);
    const assignment = judgeAssignments.find(item => item.id === id);
    const key = position?.email && position.game.review[position.email]?.key;
    if (assignment && key) await remind(assignment.competitionId, {assignment: key});
  });
  const sendBulkReminders = (id: string) => perform(() => remind(id, {bulk: 'yes'}));

  return {
    loading: !bootstrap && !loadError, loadError, busy, currentUserRole: bootstrap?.userRole ?? null,
    demoMode: bootstrap?.demoMode ?? false, canChange: bootstrap?.canChange ?? false,
    organizerName: bootstrap?.organizerName || 'Организатор', externalAdvice: bootstrap?.externalAdvice ?? false,
    currentScreen, navigate, authenticate, authenticateOrganizer, authMessage, emailCodeRequested,
    logout, competitions, selectedCompetitionId, openCompetitionDetail,
    registrationDraft, startRegistration, userProfile: bootstrap?.profile ?? blankProfile,
    participantApplications: bootstrap?.participantApplications ?? [], selectedApplicationId,
    openApplicationDetail, withdrawParticipantApplication, submitApplication, lastSubmitted, respondToJudgeSchedule,
    selectedOrganizerCompId, openOrganizerCompetition, organizerApplications, availabilitySlots, selectedSlotByComp,
    setSelectedSlotForComp: (id: string, slot: string) => setSelectedSlotByComp(previous => ({...previous, [id]: slot})),
    judgeAssignments, selectedJudgeId, openJudgeDetails: (id: string) => {setSelectedJudgeId(id); navigate('judge-assignment-details');},
    assignCandidateToAssignment, assignCandidateToPanelSlot, replacementCandidates, aiDraftStateByComp,
    updateJudgeAssignment, updateOrganizerApplicationStatus, notifications,
    recalculateAIDraft: (id: string) => scheduleAction(id, 'rebuild'), approveAIDraft: (id: string) => scheduleAction(id, 'approve'),
    schedules, askAI, markContact, sendIndividualReminder, sendBulkReminders, toastMessage, showToast,
    clearToast: () => setToastMessage(null),
  };
}

const AppContext = createContext<ReturnType<typeof useLiveState> | null>(null);

export function AppProvider({children}: {children: React.ReactNode}) {
  const value = useLiveState();
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('AppProvider is missing');
  return context;
}
