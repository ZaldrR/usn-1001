import { OrganizerShell } from '../components/OrganizerShell';
import { useApp } from '../context/AppContext';
import { RoleName } from '../types/tournament';

export function OrganizerOverviewScreen() {
  const {
    competitions,
    selectedOrganizerCompId,
    organizerApplications,
    availabilitySlots,
    judgeAssignments,
    notifications,
    navigate,
  } = useApp();

  const comp =
    competitions.find((c) => c.id === selectedOrganizerCompId) ?? competitions[0];

  const scopedApps = organizerApplications.filter((a) => a.competitionId === comp.id);
  const pendingApps = scopedApps.filter((a) => a.status === 'На рассмотрении').length;
  const acceptedApps = scopedApps.filter((a) => a.status === 'Принята').length;
  const rejectedApps = scopedApps.filter((a) => a.status === 'Отклонена').length;

  const roleBreakdown: { role: RoleName; count: number }[] = (
    ['Игрок', 'Игрок (пара)', 'Секундант', 'Судья', 'Зритель'] as RoleName[]
  )
    .map((role) => ({
      role,
      count: scopedApps.filter((a) => a.role === role).length,
    }))
    .filter((item) => item.count > 0);

  const registeredJudges = scopedApps.filter((a) => a.role === 'Судья').length;
  const acceptedJudges = scopedApps.filter(
    (a) => a.role === 'Судья' && a.status === 'Принята'
  ).length;

  const assignedJudges = judgeAssignments.filter(
    (j) => j.competitionId === comp.id && !j.isUnfilledSlot
  );
  const confirmedJudges = assignedJudges.filter(
    (j) => j.confirmationStatus === 'Подтверждено'
  ).length;
  const declinedJudges = assignedJudges.filter(
    (j) => j.confirmationStatus === 'Отказ'
  ).length;
  const unfilledPositions = judgeAssignments.filter(
    (j) => j.competitionId === comp.id && j.isUnfilledSlot
  ).length;

  const scopedSlots = availabilitySlots.filter((s) => s.competitionId === comp.id);
  const scopedNotifications = notifications.filter((n) => n.competitionId === comp.id);

  return (
    <OrganizerShell
      activeNav="overview"
      pageTitle="Обзор"
      headerRight={
        <button
          type="button"
          onClick={() => navigate('applications-management')}
          className="h-10 px-4 rounded bg-primary hover:bg-primary-container text-on-primary font-label text-label-lg transition-colors duration-state-change inline-flex items-center gap-2"
        >
          <span>К заявкам</span>
          {pendingApps > 0 && (
            <span className="px-1.5 py-0.5 rounded-sm bg-white/20 text-label-sm tabular-nums">
              {pendingApps}
            </span>
          )}
        </button>
      }
    >
      <div className="flex flex-col gap-6">
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Всего заявок в соревновании
            </span>
            <span className="font-display text-headline-lg text-on-surface tabular-nums">
              {scopedApps.length}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Принято: {acceptedApps} • Отклонено: {rejectedApps}
            </span>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Ожидают проверки
            </span>
            <span
              className={`font-display text-headline-lg tabular-nums ${
                pendingApps > 0 ? 'text-warning' : 'text-success'
              }`}
            >
              {pendingApps}
            </span>
            <button
              type="button"
              onClick={() => navigate('applications-management')}
              className="text-left font-label text-label-md text-primary hover:underline"
            >
              Открыть очередь проверки →
            </button>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Судьи (зарегистрировано / принято)
            </span>
            <span className="font-display text-headline-lg text-on-surface tabular-nums">
              {registeredJudges} / {acceptedJudges}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Подтвердили расписание: {confirmedJudges} из {assignedJudges.length}
            </span>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-2">
            <span className="font-label text-label-md text-on-surface-variant">
              Требуют внимания в коллегиях
            </span>
            <span
              className={`font-display text-headline-lg tabular-nums ${
                declinedJudges + unfilledPositions > 0 ? 'text-error' : 'text-success'
              }`}
            >
              {declinedJudges + unfilledPositions}
            </span>
            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Вакантных мест: {unfilledPositions} • Отказов: {declinedJudges}
            </span>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-title-lg text-on-surface">
                Заявки по статусам и ролям
              </h2>
              <button
                type="button"
                onClick={() => navigate('applications-management')}
                className="font-label text-label-md text-primary hover:underline"
              >
                Все заявки
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded bg-warning-container/40 border border-warning/20">
                <div className="font-label text-label-sm text-on-warning-container">
                  На рассмотрении
                </div>
                <div className="mt-1 font-title text-title-lg text-on-warning-container tabular-nums">
                  {pendingApps}
                </div>
              </div>
              <div className="p-3 rounded bg-success-container/50 border border-success/20">
                <div className="font-label text-label-sm text-on-success-container">
                  Приняты
                </div>
                <div className="mt-1 font-title text-title-lg text-on-success-container tabular-nums">
                  {acceptedApps}
                </div>
              </div>
              <div className="p-3 rounded bg-surface-container border border-outline-variant">
                <div className="font-label text-label-sm text-on-surface-variant">
                  Отклонены
                </div>
                <div className="mt-1 font-title text-title-lg text-on-surface tabular-nums">
                  {rejectedApps}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant/80">
              <span className="font-label text-label-md text-on-surface-variant">
                Распределение по ролям
              </span>
              {roleBreakdown.length === 0 ? (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Заявки по этому соревнованию пока не поступали.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {roleBreakdown.map((item) => {
                    const pct =
                      scopedApps.length > 0
                        ? Math.round((item.count / scopedApps.length) * 100)
                        : 0;
                    return (
                      <div key={item.role} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between font-body text-body-sm">
                          <span className="text-on-surface font-label text-label-md">
                            {item.role}
                          </span>
                          <span className="text-on-surface-variant tabular-nums">
                            {item.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                          <div
                            className="h-full bg-primary rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-title-lg text-on-surface">
                Готовность судейских слотов
              </h2>
              <button
                type="button"
                onClick={() => navigate('judge-availability')}
                className="font-label text-label-md text-primary hover:underline"
              >
                Подробнее по слотам
              </button>
            </div>

            {scopedSlots.length === 0 ? (
              <div className="p-5 rounded bg-surface-container-low border border-outline-variant text-center">
                <p className="font-body text-body-md text-on-surface-variant">
                  Набор судейских слотов для этого турнира завершён или не требуется.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {scopedSlots.map((slot) => {
                  const ratio = slot.required > 0 ? slot.available / slot.required : 1;
                  const pct = Math.min(100, Math.round(ratio * 100));
                  const status =
                    slot.available >= slot.required
                      ? {
                          label: 'Достаточно',
                          badgeClass: 'bg-success-container text-on-success-container',
                          barClass: 'bg-success',
                        }
                      : ratio >= 0.6
                        ? {
                            label: 'Недостаточно',
                            badgeClass: 'bg-warning-container text-on-warning-container',
                            barClass: 'bg-warning',
                          }
                        : {
                            label: 'Критическая нехватка',
                            badgeClass: 'bg-error-container text-on-error-container',
                            barClass: 'bg-error',
                          };

                  return (
                    <div
                      key={slot.id}
                      className="p-3.5 rounded border border-outline-variant bg-surface-container-low/50 flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-mono-md font-semibold text-on-surface tabular-nums">
                            {slot.time}
                          </span>
                          <span className="ml-2.5 font-body text-body-sm text-on-surface-variant">
                            {slot.subtitle}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-label text-label-md text-on-surface tabular-nums">
                            {slot.available} / {slot.required} судей
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-sm font-label text-label-sm ${status.badgeClass}`}
                          >
                            {status.label}
                          </span>
                        </div>
                      </div>

                      <div className="h-2 rounded-full bg-surface-container overflow-hidden">
                        <div
                          className={`h-full rounded-full ${status.barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <h2 className="font-title text-title-lg text-on-surface">
            Уведомления и задачи по соревнованию
          </h2>

          {scopedNotifications.length === 0 ? (
            <div className="p-4 rounded bg-success-container/30 border border-success/20 flex items-center gap-3">
              <span className="material-symbols-outlined text-success" aria-hidden="true">
                check_circle
              </span>
              <span className="font-body text-body-md text-on-surface">
                Критических замечаний по этому соревнованию нет.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scopedNotifications.map((notif) => {
                const styleMap = {
                  warning: {
                    bg: 'bg-warning-container/40 border-warning/30',
                    icon: 'warning',
                    iconColor: 'text-warning',
                  },
                  error: {
                    bg: 'bg-error-container/40 border-error/30',
                    icon: 'error',
                    iconColor: 'text-error',
                  },
                  info: {
                    bg: 'bg-lavender/50 border-primary/25',
                    icon: 'info',
                    iconColor: 'text-primary',
                  },
                }[notif.tone];

                return (
                  <div
                    key={notif.id}
                    className={`p-4 rounded border ${styleMap.bg} flex flex-col justify-between gap-3`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`material-symbols-outlined text-title-lg shrink-0 ${styleMap.iconColor}`}
                        aria-hidden="true"
                      >
                        {styleMap.icon}
                      </span>
                      <div>
                        <h3 className="font-label text-label-lg text-on-surface">{notif.title}</h3>
                        <p className="mt-1 font-body text-body-sm text-on-surface-variant">
                          {notif.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => navigate(notif.targetScreen)}
                        className="px-3 py-1.5 rounded bg-surface-container-lowest border border-outline-variant hover:border-primary text-primary font-label text-label-md transition-colors duration-state-change"
                      >
                        {notif.actionLabel}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </OrganizerShell>
  );
}
