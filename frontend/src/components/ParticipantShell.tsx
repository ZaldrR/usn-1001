import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { ScreenId } from '../types/tournament';
import { BrandLogoIcon } from './BrandLogoIcon';

interface ParticipantShellProps {
  activeNav: 'competitions' | 'my-applications';
  children: React.ReactNode;
}

export function ParticipantShell({ activeNav, children }: ParticipantShellProps) {
  const { navigate, logout, userProfile, participantApplications } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initials =
    `${userProfile.firstName?.[0] ?? 'Г'}${userProfile.lastName?.[0] ?? 'Х'}`.toUpperCase();
  const fullName = `${userProfile.firstName} ${userProfile.lastName}`.trim();

  const navItems: {
    id: 'competitions' | 'my-applications';
    label: string;
    screen: ScreenId;
    count?: number;
  }[] = [
    { id: 'competitions', label: 'Соревнования', screen: 'competitions' },
    {
      id: 'my-applications',
      label: 'Мои заявки',
      screen: 'my-applications',
      count: participantApplications.length,
    },
  ];

  const handleNav = (screen: ScreenId) => {
    setMobileMenuOpen(false);
    navigate(screen);
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => handleNav('competitions')}
              className="flex items-center gap-2.5 shrink-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
            >
              <BrandLogoIcon size="sm" />
              <span className="font-title text-title-md text-on-surface hidden sm:inline whitespace-nowrap">
                USN • Турниры
              </span>
            </button>

            <nav className="hidden md:flex items-center gap-1" aria-label="Основная навигация">
              {navItems.map((item) => {
                const isActive = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNav(item.screen)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-state-change ${
                      isActive
                        ? 'bg-lavender text-on-lavender'
                        : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                    }`}
                  >
                    <span>{item.label}</span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="text-label-md opacity-75 tabular-nums">({item.count})</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-label text-label-md shrink-0">
                {initials}
              </div>
              <span className="hidden sm:inline font-label text-label-md text-on-surface whitespace-nowrap">
                {fullName}
              </span>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-label text-label-md transition-colors duration-state-change whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                logout
              </span>
              <span className="hidden sm:inline">Выйти</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Меню навигации"
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                {mobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-outline-variant bg-surface-container-lowest px-4 py-3 flex flex-col gap-1">
            {navItems.map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.screen)}
                  className={`w-full text-left px-3.5 py-2.5 rounded font-label text-label-lg flex items-center justify-between ${
                    isActive
                      ? 'bg-lavender text-on-lavender'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && item.count > 0 && (
                    <span className="tabular-nums">{item.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {children}
    </div>
  );
}
