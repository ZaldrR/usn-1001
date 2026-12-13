export type UserRole = 'participant' | 'organizer';

export type ScreenId =
  | 'login'
  | 'competitions'
  | 'competition-detail'
  | 'registration-form'
  | 'registration-confirmation'
  | 'my-applications'
  | 'application-detail'
  | 'organizer-competitions'
  | 'organizer-overview'
  | 'applications-management'
  | 'judge-availability'
  | 'ai-judge-allocation'
  | 'judge-assignment-details'
  | 'confirmation-tracking';

export type CompetitionFormat = 'classic' | 'express' | 'team' | 'mixed';
export type CompetitionMonth = string;

export type RoleName = 'Игрок' | 'Игрок (пара)' | 'Секундант' | 'Судья' | 'Зритель';

export interface RoleOption {
  id: string;
  role: RoleName;
  badgeText: string;
  badgeTone: 'neutral' | 'secondary' | 'warning';
  description: string;
  icon: string;
}

export interface TimeSlotOption {
  id: string;
  label: string;
  subtitle: string;
  urgent?: boolean;
}

export interface Competition {
  id: string;
  title: string;
  shortTitle: string;
  format: CompetitionFormat;
  formatLabel: string;
  month: CompetitionMonth;
  isOpen: boolean;
  statusLabel: string;
  description: string;
  fullDescription: string;
  dates: string;
  timeRange: string;
  location: string;
  deadlineText: string;
  deadlineShort: string;
  roles: RoleOption[];
  judgeSlots: TimeSlotOption[];
  panels: JudgePanel[];
}

export interface UserProfile {
  lastName: string;
  firstName: string;
  middleName: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  club: string;
  position: string;
  company: string;
}

export type ApplicationStatus = 'На рассмотрении' | 'Принята' | 'Отклонена' | 'Отменена';
export type ConfirmationState = 'Ожидает подтверждения' | 'Подтверждено' | 'Отказ';

export type JudgePanel = string;

export interface JudgeAssignedSchedule {
  key?: string;
  assignedTime: string;
  panel: JudgePanel;
  location?: string;
  confirmationStatus: ConfirmationState;
}

export interface ParticipantApplication {
  id: string;
  competitionId: string;
  competitionTitle: string;
  competitionShortTitle: string;
  role: RoleName;
  status: ApplicationStatus;
  submittedAt: string;
  slots: string[];
  partnerName?: string;
  playerToSecond?: string;
  additionalInfo?: string;
  profileSnapshot: UserProfile;
  deadlineOpen: boolean;
  slotIds?: string[];
  statusNote?: string;
  judgeSchedule?: JudgeAssignedSchedule;
  judgeSchedules?: JudgeAssignedSchedule[];
}

export interface OrganizerApplication {
  id: string;
  competitionId: string;
  applicantName: string;
  email: string;
  phone: string;
  cityClub: string;
  positionCompany: string;
  role: RoleName;
  submittedAt: string;
  status: ApplicationStatus;
  slots?: string[];
  partnerName?: string;
  playerToSecond?: string;
  additionalInfo?: string;
  warningNote?: string;
}

export interface SlotJudgeItem {
  id: string;
  name: string;
  cityClub: string;
  experienceLabel: string;
  assignedPanel?: JudgePanel;
}

export interface AvailabilitySlot {
  id: string;
  competitionId: string;
  time: string;
  subtitle: string;
  available: number;
  required: number;
  judges: SlotJudgeItem[];
}

export interface JudgeAssignment {
  id: string;
  competitionId: string;
  initials: string;
  name: string;
  meta: string;
  panel: JudgePanel;
  slot: string;
  availableSlots: string[];
  aiScore: number;
  roleExpertise: number;
  finalsExpertise: number;
  conflictLabel: string;
  conflictTone: 'success' | 'warning';
  warningTitle?: string;
  warningDescription?: string;
  assignmentStatus: 'Утверждено' | 'Обновлено' | 'Черновик';
  confirmationStatus: ConfirmationState;
  confirmationNote?: string;
  reminderSentAt?: string;
  isUnfilledSlot?: boolean;
  isAiRecommended?: boolean;
  manuallyAssigned?: boolean;
  offered?: boolean;
}

export interface ReplacementCandidate {
  id: string;
  competitionId: string;
  name: string;
  initials: string;
  meta: string;
  detailLine: string;
  aiScore: number;
  roleExpertise: number;
  finalsExpertise: number;
  availableSlots: string[];
  hasConflict: boolean;
}

export interface CompetitionNotification {
  id: string;
  competitionId: string;
  tone: 'warning' | 'info' | 'error';
  title: string;
  description: string;
  targetScreen: ScreenId;
  actionLabel: string;
}
