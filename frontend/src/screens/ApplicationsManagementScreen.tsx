import { useState } from 'react';
import { OrganizerShell } from '../components/OrganizerShell';
import { useApp } from '../context/AppContext';
import { ApplicationStatus, OrganizerApplication, RoleName } from '../types/tournament';

export function ApplicationsManagementScreen() {
  const {
    competitions,
    selectedOrganizerCompId,
    organizerApplications,
    updateOrganizerApplicationStatus,
  } = useApp();

  const [activeTab, setActiveTab] = useState<ApplicationStatus>('На рассмотрении');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | RoleName>('all');
  const [inspectedApp, setInspectedApp] = useState<OrganizerApplication | null>(null);

  const currentComp =
    competitions.find((c) => c.id === selectedOrganizerCompId) ?? competitions[0];

  const scopedApps = organizerApplications.filter(
    (app) => app.competitionId === currentComp.id
  );

  const counts = {
    'На рассмотрении': scopedApps.filter((a) => a.status === 'На рассмотрении').length,
    Принята: scopedApps.filter((a) => a.status === 'Принята').length,
    Отклонена: scopedApps.filter((a) => a.status === 'Отклонена').length,
    Отменена: scopedApps.filter((a) => a.status === 'Отменена').length,
  };

  const filteredApps = scopedApps.filter((app) => {
    const matchesTab = app.status === activeTab;
    const matchesRole = roleFilter === 'all' || app.role === roleFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      app.applicantName.toLowerCase().includes(q) ||
      app.email.toLowerCase().includes(q) ||
      app.cityClub.toLowerCase().includes(q);
    return matchesTab && matchesRole && matchesSearch;
  });

  const handleDecision = (appId: string, status: ApplicationStatus) => {
    updateOrganizerApplicationStatus(appId, status);
    setInspectedApp(null);
  };

  const tabs: { status: ApplicationStatus; label: string; count: number }[] = [
    { status: 'На рассмотрении', label: 'На рассмотрении', count: counts['На рассмотрении'] },
    { status: 'Принята', label: 'Приняты', count: counts['Принята'] },
    { status: 'Отклонена', label: 'Отклонены', count: counts['Отклонена'] },
    { status: 'Отменена', label: 'Отменены', count: counts['Отменена'] },
  ];

  const emptyMessageMap: Record<ApplicationStatus, string> = {
    'На рассмотрении': 'В разделе «На рассмотрении» заявок нет.',
    Принята: 'В разделе «Приняты» пока нет заявок.',
    Отклонена: 'В разделе «Отклонены» заявок нет.',
    Отменена: 'Отозванных заявок пока нет.',
  };

  const getStatusBadge = (status: ApplicationStatus) => {
    if (status === 'Принята') {
      return 'bg-success-container text-on-success-container';
    }
    if (status === 'Отклонена') {
      return 'bg-error-container text-on-error-container';
    }
    return 'bg-warning-container text-on-warning-container';
  };

  return (
    <OrganizerShell activeNav="applications" pageTitle="Заявки">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2 border-b border-outline-variant lg:border-b-0 pb-2 lg:pb-0">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.status;
              return (
                <button
                  key={tab.status}
                  type="button"
                  onClick={() => setActiveTab(tab.status)}
                  className={`px-4 py-2 rounded font-label text-label-lg inline-flex items-center gap-2 transition-colors duration-state-change ${
                    isActive
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-label-sm tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-on-primary'
                        : 'bg-surface-container text-on-surface'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <span
                className="material-symbols-outlined text-body-lg text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по ФИО, email, клубу"
                className="h-10 w-64 pl-9 pr-3 rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | RoleName)}
              aria-label="Фильтр по роли"
              className="h-10 px-3 rounded border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="all">Все роли</option>
              <option value="Игрок">Игрок</option>
              <option value="Игрок (пара)">Игрок (пара)</option>
              <option value="Секундант">Секундант</option>
              <option value="Судья">Судья</option>
              <option value="Зритель">Зритель</option>
            </select>
          </div>
        </div>

        <section className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
          {filteredApps.length === 0 ? (
            <div className="p-10 text-center flex flex-col items-center gap-2">
              <span
                className="material-symbols-outlined text-headline-lg text-on-surface-variant"
                aria-hidden="true"
              >
                inbox
              </span>
              <p className="font-title text-title-md text-on-surface">
                {searchQuery || roleFilter !== 'all'
                  ? 'Заявки по заданному фильтру не найдены'
                  : emptyMessageMap[activeTab]}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low/60 font-label text-label-md text-on-surface-variant">
                    <th className="py-3 px-4">Участник</th>
                    <th className="py-3 px-4">Роль</th>
                    <th className="py-3 px-4">Данные по роли</th>
                    <th className="py-3 px-4">Дата подачи</th>
                    <th className="py-3 px-4">Статус</th>
                    <th className="py-3 px-4 text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/70">
                  {filteredApps.map((app) => (
                    <tr
                      key={app.id}
                      onClick={() => setInspectedApp(app)}
                      className="hover:bg-surface-container-low/60 cursor-pointer transition-colors duration-state-change"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-label text-label-lg text-on-surface">
                          {app.applicantName}
                        </div>
                        <div className="font-body text-body-sm text-on-surface-variant">
                          {app.cityClub}
                        </div>
                        {app.warningNote && (
                          <div className="mt-1 inline-flex items-center gap-1 text-label-sm font-label text-warning">
                            <span
                              className="material-symbols-outlined text-body-sm"
                              aria-hidden="true"
                            >
                              warning
                            </span>
                            <span>{app.warningNote}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-sm bg-secondary-container text-on-secondary-container font-label text-label-md whitespace-nowrap">
                          {app.role}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-body text-body-sm text-on-surface-variant max-w-xs">
                        {app.role === 'Судья' && (
                          <span>
                            {app.slots && app.slots.length > 0
                              ? `Слоты: ${app.slots.join(', ')}`
                              : 'Слоты не указаны'}
                          </span>
                        )}
                        {app.role === 'Игрок (пара)' && (
                          <span>Напарник: {app.partnerName || 'не указан'}</span>
                        )}
                        {app.role === 'Секундант' && (
                          <span>Игрок: {app.playerToSecond || 'не указан'}</span>
                        )}
                        {(app.role === 'Игрок' || app.role === 'Зритель') && (
                          <span>{app.positionCompany}</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-mono-md text-on-surface-variant tabular-nums whitespace-nowrap">
                        {app.submittedAt}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-sm font-label text-label-md whitespace-nowrap ${getStatusBadge(
                            app.status
                          )}`}
                        >
                          {app.status}
                        </span>
                      </td>

                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          {app.status === 'На рассмотрении' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDecision(app.id, 'Принята')}
                                className="px-3 py-1.5 rounded bg-success hover:bg-success/90 text-on-success font-label text-label-md transition-colors duration-state-change"
                              >
                                Принять
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDecision(app.id, 'Отклонена')}
                                className="px-3 py-1.5 rounded border border-error/40 text-error hover:bg-error-container/50 font-label text-label-md transition-colors duration-state-change"
                              >
                                Отклонить
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => setInspectedApp(app)}
                            className="px-3 py-1.5 rounded border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-md transition-colors duration-state-change"
                          >
                            Открыть
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {inspectedApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/45 p-4"
          onClick={() => setInspectedApp(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-surface-container-lowest border border-outline-variant rounded-md shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between gap-4">
              <div>
                <h2 id="app-modal-title" className="font-title text-title-lg text-on-surface">
                  Карточка заявки
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {currentComp.shortTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedApp(null)}
                aria-label="Закрыть окно"
                className="p-1.5 rounded text-on-surface-variant hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant/80">
                <div>
                  <div className="font-title text-title-md text-on-surface">
                    {inspectedApp.applicantName}
                  </div>
                  <div className="font-body text-body-sm text-on-surface-variant">
                    Подана: <span className="tabular-nums">{inspectedApp.submittedAt}</span>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-sm font-label text-label-md ${getStatusBadge(
                    inspectedApp.status
                  )}`}
                >
                  {inspectedApp.status}
                </span>
              </div>

              {inspectedApp.warningNote && (
                <div className="p-3.5 rounded bg-warning-container/60 border border-warning/30 flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-warning shrink-0" aria-hidden="true">
                    warning
                  </span>
                  <span className="font-body text-body-sm text-on-warning-container">
                    {inspectedApp.warningNote}
                  </span>
                </div>
              )}

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Роль в турнире</dt>
                  <dd className="mt-0.5 font-label text-label-lg text-on-surface">
                    {inspectedApp.role}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Город и клуб</dt>
                  <dd className="mt-0.5 font-body text-body-md text-on-surface">
                    {inspectedApp.cityClub}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Email</dt>
                  <dd className="mt-0.5 font-mono text-mono-md text-on-surface">
                    {inspectedApp.email}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-on-surface-variant">Телефон</dt>
                  <dd className="mt-0.5 font-mono text-mono-md text-on-surface tabular-nums">
                    {inspectedApp.phone}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="font-label text-label-sm text-on-surface-variant">
                    Должность и компания
                  </dt>
                  <dd className="mt-0.5 font-body text-body-md text-on-surface">
                    {inspectedApp.positionCompany}
                  </dd>
                </div>

                {inspectedApp.role === 'Судья' && (
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-variant">
                      Отмеченные временные слоты
                    </dt>
                    <dd className="mt-1 flex flex-wrap gap-2">
                      {inspectedApp.slots && inspectedApp.slots.length > 0 ? (
                        inspectedApp.slots.map((slot) => (
                          <span
                            key={slot}
                            className="px-2.5 py-1 rounded-sm bg-lavender text-on-lavender font-mono text-mono-md"
                          >
                            {slot}
                          </span>
                        ))
                      ) : (
                        <span className="font-body text-body-sm text-warning">
                          Временные слоты не выбраны
                        </span>
                      )}
                    </dd>
                  </div>
                )}

                {inspectedApp.partnerName && (
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-variant">Напарник</dt>
                    <dd className="mt-0.5 font-body text-body-md text-on-surface">
                      {inspectedApp.partnerName}
                    </dd>
                  </div>
                )}

                {inspectedApp.playerToSecond && (
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-variant">
                      Игрок для секундирования
                    </dt>
                    <dd className="mt-0.5 font-body text-body-md text-on-surface">
                      {inspectedApp.playerToSecond}
                    </dd>
                  </div>
                )}

                {inspectedApp.additionalInfo && (
                  <div className="sm:col-span-2">
                    <dt className="font-label text-label-sm text-on-surface-variant">
                      Комментарий участника
                    </dt>
                    <dd className="mt-0.5 font-body text-body-md text-on-surface">
                      {inspectedApp.additionalInfo}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="px-6 py-4 border-t border-outline-variant bg-surface-container-low/50 flex flex-wrap items-center justify-end gap-3">
              {inspectedApp.status === 'На рассмотрении' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleDecision(inspectedApp.id, 'Отклонена')}
                    className="h-10 px-4 rounded border border-error/40 text-error hover:bg-error-container/50 font-label text-label-lg transition-colors duration-state-change"
                  >
                    Отклонить заявку
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision(inspectedApp.id, 'Принята')}
                    className="h-10 px-5 rounded bg-success hover:bg-success/90 text-on-success font-label text-label-lg transition-colors duration-state-change"
                  >
                    Принять заявку
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setInspectedApp(null)}
                  className="h-10 px-4 rounded border border-outline-variant text-on-surface hover:bg-surface-container font-label text-label-lg transition-colors duration-state-change"
                >
                  Закрыть
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </OrganizerShell>
  );
}
