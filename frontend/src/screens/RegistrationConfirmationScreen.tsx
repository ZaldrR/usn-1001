import { ParticipantShell } from '../components/ParticipantShell';
import { useApp } from '../context/AppContext';

export function RegistrationConfirmationScreen() {
  const { lastSubmitted, navigate, openApplicationDetail } = useApp();

  if (!lastSubmitted) {
    return (
      <ParticipantShell activeNav="my-applications">
        <main className="flex-1 flex items-center justify-center p-6">
          <button
            type="button"
            onClick={() => navigate('my-applications')}
            className="px-6 py-3 rounded bg-primary-container text-on-primary-container font-label text-label-lg"
          >
            Перейти к моим заявкам
          </button>
        </main>
      </ParticipantShell>
    );
  }

  return (
    <ParticipantShell activeNav="my-applications">
      <main className="flex-1 flex items-center justify-center p-6 md:p-10">
        <div className="max-w-2xl w-full bg-surface-container-lowest border border-outline-variant rounded-xl p-8 md:p-10 flex flex-col items-center text-center gap-6">
          <div className="w-16 h-16 rounded-full bg-success-container text-success flex items-center justify-center">
            <span
              className="material-symbols-outlined text-display-lg"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              check_circle
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="font-headline text-headline-md md:text-headline-lg text-on-surface text-balance">
              Заявка успешно отправлена!
            </h1>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              Мы получили вашу заявку от {lastSubmitted.email}.
              Организатор рассмотрит заявку в ближайшее время.
            </p>
          </div>

          <div className="w-full bg-surface-container-low border border-outline-variant rounded-lg p-5 flex flex-col gap-3 text-left">
            <div className="flex items-center justify-between gap-4">
              <span className="font-label text-label-md text-on-surface-variant">Соревнование</span>
              <span className="font-title text-title-md text-on-surface text-right">
                {lastSubmitted.competitionTitle}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-label text-label-md text-on-surface-variant">
                Выбранная роль
              </span>
              <span className="font-title text-title-md text-on-surface">
                {lastSubmitted.role}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-label text-label-md text-on-surface-variant">
                {lastSubmitted.role === 'Судья' ? 'Выбранные слоты' : 'Параметры участия'}
              </span>
              <span className="font-mono text-mono-md text-on-surface tabular-nums text-right">
                {lastSubmitted.detailsText}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 pt-2 border-t border-outline-variant">
              <span className="font-label text-label-md text-on-surface-variant">
                Текущий статус
              </span>
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-lavender text-on-lavender font-label text-label-md">
                На рассмотрении
              </span>
            </div>
          </div>

          <div className="w-full flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => openApplicationDetail(lastSubmitted.applicationId)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change whitespace-nowrap"
            >
              <span className="font-label text-label-lg">Открыть мою заявку</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('competitions')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors duration-state-change whitespace-nowrap"
            >
              <span className="font-label text-label-lg">К списку соревнований</span>
            </button>
          </div>
        </div>
      </main>
    </ParticipantShell>
  );
}
