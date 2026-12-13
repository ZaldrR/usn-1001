import React, { useState } from 'react';
import { BrandLogoIcon } from '../components/BrandLogoIcon';
import { useApp } from '../context/AppContext';

export function LoginScreen() {
  const { authenticate, authenticateOrganizer, busy, demoMode, emailCodeRequested, authMessage } = useApp();
  const [organizer, setOrganizer] = useState(false);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [infoModal, setInfoModal] = useState<'help' | 'privacy' | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (organizer) {
      authenticateOrganizer(username, password);
    } else {
      authenticate(email.trim(), code);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-6 md:p-10 bg-surface text-on-surface">
      {/* Minimal Top Bar */}
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BrandLogoIcon size="lg" />
          <div className="flex flex-col">
            <span className="font-title text-title-md text-on-surface">
              USN
            </span>
            <span className="font-body text-body-sm text-on-surface-variant">
              Платформа соревнований
            </span>
          </div>
        </div>
      </header>

      {/* Main Centered Single-Entry Auth Card */}
      <main className="max-w-lg w-full mx-auto my-12">
        <form
          onSubmit={handleSubmit}
          className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 md:p-10 flex flex-col gap-7"
        >
          <div className="flex flex-col gap-3">
            <h1 className="font-headline text-headline-lg text-on-surface text-balance">
              Вход на турнирную платформу
            </h1>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              Войдите по почте участника USN или под учётной записью организатора.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {organizer ? (
              <>
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  Имя пользователя организатора
                  <input value={username} onChange={(event) => setUsername(event.target.value)} required autoComplete="username"
                    className="w-full rounded border border-outline-variant px-3.5 py-2.5 font-body text-body-md" />
                </label>
                <label className="flex flex-col gap-1.5 font-label text-label-md">
                  Пароль
                  <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password"
                    className="w-full rounded border border-outline-variant px-3.5 py-2.5 font-body text-body-md" />
                </label>
              </>
            ) : <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-md text-on-surface">
                Email учётной записи USN
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.ru"
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              />
            </label>}
            {!organizer && emailCodeRequested && (
              <label className="flex flex-col gap-1.5 font-label text-label-md">
                Код из письма
                <input value={code} onChange={(event) => setCode(event.target.value)} maxLength={6} inputMode="numeric"
                  autoComplete="one-time-code" className="rounded border border-outline-variant px-3.5 py-2.5" />
              </label>
            )}
            {!organizer && authMessage && <p role="status" className="font-body text-body-sm">{authMessage}</p>}

            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-3.5 flex flex-col gap-2">
              <span className="font-label text-label-sm text-on-surface-variant">
                Тип входа{demoMode ? ' · демонстрационные данные' : ''}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOrganizer(false)}
                  className={`px-3 py-1.5 rounded text-left font-label text-label-md border transition-colors duration-state-change ${
                    !organizer
                      ? 'bg-lavender border-primary text-on-lavender'
                      : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Участник
                </button>
                <button
                  type="button"
                  onClick={() => setOrganizer(true)}
                  className={`px-3 py-1.5 rounded text-left font-label text-label-md border transition-colors duration-state-change ${
                    organizer
                      ? 'bg-lavender border-primary text-on-lavender'
                      : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Организатор
                </button>
              </div>
            </div>
          </div>

          <button
            type="submit" disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              login
            </span>
            <span className="font-label text-label-lg">{organizer || demoMode ? 'Войти через платформу USN' : code ? 'Подтвердить код' : 'Получить код'}</span>
          </button>
        </form>
      </main>

      {/* Footer */}
      <footer className="max-w-6xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-outline-variant text-on-surface-variant">
        <span className="font-body text-body-sm">© 2026 USN</span>
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setInfoModal('help')}
            className="font-body text-body-sm hover:text-on-surface"
          >
            Помощь участникам
          </button>
          <button
            type="button"
            onClick={() => setInfoModal('privacy')}
            className="font-body text-body-sm hover:text-on-surface"
          >
            Политика конфиденциальности
          </button>
        </div>
      </footer>

      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl max-w-md w-full p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-title text-title-lg text-on-surface">
                {infoModal === 'help' ? 'Помощь участникам' : 'Политика конфиденциальности'}
              </h2>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Закрыть"
                className="p-1.5 rounded text-on-surface-variant hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-md">close</span>
              </button>
            </div>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              {infoModal === 'help'
                ? 'Используйте ваш email из аккаунта USN. Для входа организатора используйте выданные вашей команде данные.'
                : 'Персональные данные (ФИО, контакты, место работы, принадлежность к клубу) используются исключительно для организации турниров, жеребьёвки, исключения конфликтов интересов в судействе и информирования о расписании.'}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="px-4 py-2 rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md"
              >
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
