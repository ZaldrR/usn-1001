import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ScreenId } from '../types/tournament';
import { BrandLogoIcon } from './BrandLogoIcon';

export type OrganizerNavSection =
  | 'overview'
  | 'applications'
  | 'availability'
  | 'allocation'
  | 'confirmations';

interface OrganizerShellProps {
  activeNav: OrganizerNavSection;
  pageTitle: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export function OrganizerShell({
  activeNav,
  pageTitle,
  headerRight,
  children,
}: OrganizerShellProps) {
  const {
    competitions,
    organizerName,
    selectedOrganizerCompId,
    openOrganizerCompetition,
    organizerApplications,
    navigate,
    logout,
  } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const currentComp =
    competitions.find((c) => c.id === selectedOrganizerCompId) ?? competitions[0];

  const scopedPendingCount = organizerApplications.filter(
    (a) => a.competitionId === currentComp.id && a.status === 'На рассмотрении'
  ).length;

  const navItems: {
    id: OrganizerNavSection;
    label: string;
    icon: string;
    screen: ScreenId;
    badge?: number;
  }[] = [
    { id: 'overview', label: 'Обзор', icon: 'dashboard', screen: 'organizer-overview' },
    {
      id: 'applications',
      label: 'Заявки',
      icon: 'assignment',
      screen: 'applications-management',
      badge: scopedPendingCount,
    },
    {
      id: 'availability',
      label: 'Судьи и доступность',
      icon: 'schedule',
      screen: 'judge-availability',
    },
    {
      id: 'allocation',
      label: 'Распределение судей',
      icon: 'balance',
      screen: 'ai-judge-allocation',
    },
    {
      id: 'confirmations',
      label: 'Подтверждения',
      icon: 'mark_email_read',
      screen: 'confirmation-tracking',
    },
  ];

  const handleNav = (screen: ScreenId) => {
    setSidebarOpen(false);
    navigate(screen);
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full justify-between">
      <div className="flex flex-col gap-4">
        <div className="px-4 h-16 flex items-center gap-2.5 border-b border-outline-variant">
          <BrandLogoIcon size="sm" />
          <div className="flex flex-col">
            <span className="font-title text-label-lg text-on-surface leading-tight">
              USN • Организатор
            </span>
            <span className="font-body text-label-sm text-on-surface-variant leading-tight">
              Рабочее пространство
            </span>
          </div>
        </div>

        <div className="px-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              navigate('organizer-competitions');
            }}
            className="w-full px-3 py-2 rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container text-on-surface font-label text-label-md flex items-center gap-2 transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              arrow_back
            </span>
            <span>Все соревнования</span>
          </button>

          <div className="flex flex-col gap-1 pt-1">
            <label
              htmlFor="organizer-comp-switcher"
              className="px-1 font-label text-label-sm text-on-surface-variant"
            >
              Активное соревнование
            </label>
            <select
              id="organizer-comp-switcher"
              value={currentComp.id}
              onChange={(e) => {
                setSidebarOpen(false);
                openOrganizerCompetition(e.target.value);
              }}
              className="w-full h-9 px-2.5 rounded border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface focus:outline-none focus:border-primary"
            >
              {competitions.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.shortTitle}
                </option>
              ))}
            </select>
          </div>
        </div>

        <nav className="px-3 flex flex-col gap-1" aria-label="Разделы соревнования">
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.screen)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full px-3 py-2.5 rounded font-label text-label-lg flex items-center justify-between transition-colors duration-state-change text-left ${
                  isActive
                    ? 'bg-lavender text-on-lavender'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="material-symbols-outlined text-body-lg shrink-0" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-label-sm tabular-nums shrink-0 ${
                      isActive
                        ? 'bg-primary text-on-primary'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-outline-variant flex flex-col gap-3">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-8 h-8 rounded-full bg-indigo-deep text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
            {organizerName.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-label text-label-md text-on-surface truncate">
              {organizerName}
            </div>
            <div className="font-body text-label-sm text-on-surface-variant">
              Организатор
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="w-full px-3 py-2 rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-label text-label-md flex items-center justify-center gap-2 transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
            logout
          </span>
          <span>Выйти</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      <aside className="hidden lg:block w-68 shrink-0 bg-surface-container-lowest border-r border-outline-variant sticky top-0 h-screen">
        <SidebarContent />
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-on-background/40"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-surface-container-lowest h-full border-r border-outline-variant">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Открыть меню"
                className="lg:hidden p-2 -ml-2 rounded text-on-surface-variant hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  menu
                </span>
              </button>

              <div className="flex flex-col gap-0.5 min-w-0">
                <nav
                  aria-label="Хлебные крошки"
                  className="flex flex-wrap items-center gap-1.5 font-body text-body-sm text-on-surface-variant"
                >
                  <button
                    type="button"
                    onClick={() => navigate('organizer-competitions')}
                    className="hover:text-primary transition-colors duration-state-change"
                  >
                    Соревнования
                  </button>
                  <span aria-hidden="true">→</span>
                  <button
                    type="button"
                    onClick={() => navigate('organizer-overview')}
                    className="hover:text-primary transition-colors duration-state-change truncate max-w-[260px]"
                  >
                    {currentComp.shortTitle}
                  </button>
                  <span aria-hidden="true">→</span>
                  <span className="text-on-surface font-label text-label-md">{pageTitle}</span>
                </nav>

                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-headline-md text-on-surface truncate">
                    {currentComp.title}
                  </h1>
                  <span className="px-2 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container font-label text-label-sm shrink-0">
                    {currentComp.dates}
                  </span>
                </div>
              </div>
            </div>

            {headerRight && <div className="flex items-center gap-2.5 shrink-0">{headerRight}</div>}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
