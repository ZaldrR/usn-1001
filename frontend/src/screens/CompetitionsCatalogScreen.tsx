import { useMemo, useState } from 'react';
import { ParticipantShell } from '../components/ParticipantShell';
import { useApp } from '../context/AppContext';
import { CompetitionFormat, CompetitionMonth } from '../types/tournament';

export function CompetitionsCatalogScreen() {
  const { competitions, participantApplications, openCompetitionDetail } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | CompetitionFormat>('all');
  const [dateFilter, setDateFilter] = useState<'all' | CompetitionMonth>('all');
  const [onlyOpen, setOnlyOpen] = useState(false);

  const openCount = useMemo(
    () => competitions.filter((c) => c.isOpen).length,
    [competitions]
  );

  const filteredCompetitions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return competitions.filter((c) => {
      if (onlyOpen && !c.isOpen) return false;
      if (formatFilter !== 'all' && c.format !== formatFilter) return false;
      if (dateFilter !== 'all' && c.month !== dateFilter) return false;
      if (q) {
        const hay = `${c.title} ${c.description} ${c.location} ${c.formatLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [competitions, searchQuery, formatFilter, dateFilter, onlyOpen]);

  const resetFilters = () => {
    setSearchQuery('');
    setFormatFilter('all');
    setDateFilter('all');
    setOnlyOpen(false);
  };

  return (
    <ParticipantShell activeNav="competitions">
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10 flex flex-col gap-8">
        {/* Page Header */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex flex-col gap-2 max-w-2xl">
            <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
              Соревнования
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              Выберите турнир, чтобы ознакомиться с условиями, проверить статус участия или подать
              заявку.
            </p>
          </div>
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-lavender text-on-lavender self-start md:self-auto shrink-0">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              event_available
            </span>
            <span className="font-label text-label-md tabular-nums whitespace-nowrap">
              Открыта запись на {openCount} турнира
            </span>
          </div>
        </section>

        {/* Search and Filters Bar */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 md:p-5 flex flex-col lg:flex-row items-stretch lg:items-center gap-4">
          <div className="flex-1 relative flex items-center">
            <span
              className="material-symbols-outlined absolute left-3.5 text-on-surface-variant pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              id="search-competitions"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Поиск по названию турнира или городу..."
              className="w-full rounded border border-outline-variant bg-surface-container-lowest pl-10 pr-4 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Фильтр по формату"
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as 'all' | CompetitionFormat)}
              className="rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            >
              <option value="all">Все форматы</option>
              <option value="classic">Классика</option>
              <option value="express">Экспресс</option>
              <option value="team">Командный</option>
              <option value="mixed">Смешанный</option>
            </select>

            <select
              aria-label="Фильтр по дате"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as 'all' | CompetitionMonth)}
              className="rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
            >
              <option value="all">Любая дата</option>
              {[...new Set(competitions.map(comp => comp.month))].sort().map(month => (
                <option key={month} value={month}>{new Intl.DateTimeFormat('ru', {month: 'long', year: 'numeric', timeZone: 'UTC'})
                  .format(new Date(month + '-01T00:00:00Z'))}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyOpen((prev) => !prev)}
              aria-pressed={onlyOpen}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full font-label text-label-md whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                onlyOpen
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-lavender text-on-lavender hover:bg-secondary-container'
              }`}
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                check_circle
              </span>
              <span>Только с открытой регистрацией</span>
            </button>
          </div>
        </section>

        {/* Competitions Grid */}
        {filteredCompetitions.length === 0 ? (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-10 text-center flex flex-col items-center gap-4">
            <span className="material-symbols-outlined text-display-lg text-on-surface-variant">
              search_off
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-title-lg text-on-surface">
                Турниры по заданным параметрам не найдены
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Попробуйте изменить поисковый запрос или сбросить фильтры.
              </p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="px-5 py-2.5 rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg"
            >
              Сбросить фильтры
            </button>
          </section>
        ) : (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {filteredCompetitions.map((comp) => {
              const userApp = participantApplications.find(
                (a) => a.competitionId === comp.id
              );

              return (
                <article
                  key={comp.id}
                  onClick={() => openCompetitionDetail(comp.id)}
                  className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col justify-between gap-6 hover:border-primary transition-colors duration-state-change cursor-pointer"
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-label text-label-md text-secondary">
                        {comp.formatLabel} · {comp.location}
                      </span>

                      {userApp ? (
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-md shrink-0 ${
                            userApp.status === 'Принята'
                              ? 'bg-success-container text-on-success-container'
                              : userApp.status === 'Отклонена'
                                ? 'bg-error-container text-on-error-container'
                                : 'bg-lavender text-on-lavender'
                          }`}
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            {userApp.status === 'Отклонена' ? 'cancel' : 'check_circle'}
                          </span>
                          <span>
                            {userApp.status === 'Отклонена'
                              ? 'Заявка отклонена'
                              : `Вы зарегистрированы (${userApp.role})`}
                          </span>
                        </span>
                      ) : comp.isOpen ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md shrink-0">
                          Регистрация открыта
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-container-highest text-on-surface-variant font-label text-label-md shrink-0">
                          Регистрация закрыта
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-2">
                      <h2 className="font-title text-title-lg text-on-surface text-balance">
                        {comp.title}
                      </h2>
                      <p className="font-body text-body-md text-on-surface-variant text-pretty">
                        {comp.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="flex items-center gap-2 text-on-surface-variant">
                        <span
                          className="material-symbols-outlined text-title-md text-primary"
                          aria-hidden="true"
                        >
                          calendar_today
                        </span>
                        <span className="font-body text-body-sm tabular-nums">{comp.dates}</span>
                      </div>
                      <div className="flex items-center gap-2 text-on-surface-variant">
                        <span
                          className="material-symbols-outlined text-title-md text-primary"
                          aria-hidden="true"
                        >
                          schedule
                        </span>
                        <span className="font-mono text-mono-md tabular-nums">
                          {comp.timeRange}
                        </span>
                      </div>
                    </div>

                    {comp.isOpen && (
                      <div className="text-body-sm text-on-surface-variant">
                        <span className="font-medium text-on-surface">Роли: </span>
                        {comp.roles.map((r) => r.role).join(' · ')}
                      </div>
                    )}
                  </div>

                  <footer className="pt-4 border-t border-outline-variant flex items-center justify-between gap-3">
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {userApp ? `Статус заявки: ${userApp.status}` : comp.deadlineText}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCompetitionDetail(comp.id);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
                    >
                      <span className="font-label text-label-lg">Подробнее</span>
                      <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                        arrow_forward
                      </span>
                    </button>
                  </footer>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </ParticipantShell>
  );
}
