import { OrganizerShell } from '../components/OrganizerShell';
import { useApp } from '../context/AppContext';

export function JudgeAvailabilityScreen() {
  const {
    competitions,
    selectedOrganizerCompId,
    availabilitySlots,
    selectedSlotByComp,
    setSelectedSlotForComp,
    navigate,
  } = useApp();

  const currentComp =
    competitions.find((c) => c.id === selectedOrganizerCompId) ?? competitions[0];

  const scopedSlots = availabilitySlots.filter(
    (s) => s.competitionId === currentComp.id
  );

  const selectedSlotId = selectedSlotByComp[currentComp.id] ?? scopedSlots[0]?.id;
  const activeSlot =
    scopedSlots.find((s) => s.id === selectedSlotId) ?? scopedSlots[0] ?? null;

  const getSlotStatus = (available: number, required: number) => {
    const ratio = required > 0 ? available / required : 1;
    if (available >= required) {
      return {
        label: 'Достаточно',
        badge: 'bg-success-container text-on-success-container',
        bar: 'bg-success',
      };
    }
    if (ratio >= 0.6) {
      return {
        label: 'Недостаточно',
        badge: 'bg-warning-container text-on-warning-container',
        bar: 'bg-warning',
      };
    }
    return {
      label: 'Критическая нехватка',
      badge: 'bg-error-container text-on-error-container',
      bar: 'bg-error',
    };
  };

  return (
    <OrganizerShell
      activeNav="availability"
      pageTitle="Судьи и доступность"
      headerRight={
        <button
          type="button"
          onClick={() => navigate('ai-judge-allocation')}
          className="h-10 px-4 rounded bg-primary hover:bg-primary-container text-on-primary font-label text-label-lg transition-colors duration-state-change"
        >
          К распределению судей
        </button>
      }
    >
      {scopedSlots.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-10 text-center flex flex-col items-center gap-3">
          <span
            className="material-symbols-outlined text-headline-lg text-on-surface-variant"
            aria-hidden="true"
          >
            event_available
          </span>
          <h2 className="font-title text-title-lg text-on-surface">
            Слоты доступности не активны
          </h2>
          <p className="font-body text-body-md text-on-surface-variant max-w-md">
            Регистрация и формирование судейских слотов для этого соревнования завершены.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-on-surface">
                Временные слоты соревнования
              </h2>
              <span className="font-body text-body-sm text-on-surface-variant">
                Нажмите на слот, чтобы увидеть доступных судей
              </span>
            </div>

            {scopedSlots.map((slot) => {
              const isSelected = activeSlot?.id === slot.id;
              const status = getSlotStatus(slot.available, slot.required);
              const pct = Math.min(
                100,
                Math.round((slot.available / Math.max(1, slot.required)) * 100)
              );

              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => setSelectedSlotForComp(currentComp.id, slot.id)}
                  className={`w-full text-left p-5 rounded-md border transition-all duration-state-change flex flex-col gap-3 ${
                    isSelected
                      ? 'bg-lavender/35 border-primary ring-1 ring-primary'
                      : 'bg-surface-container-lowest border-outline-variant hover:border-primary/50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-title-md font-semibold text-on-surface tabular-nums">
                        {slot.time}
                      </div>
                      <div className="font-body text-body-sm text-on-surface-variant">
                        {slot.subtitle}
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-sm font-label text-label-md ${status.badge}`}
                    >
                      {status.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between font-label text-label-md">
                    <span className="text-on-surface-variant">Укомплектованность слота</span>
                    <span className="text-on-surface tabular-nums">
                      Доступно {slot.available} из {slot.required} требуемых
                    </span>
                  </div>

                  <div className="h-2.5 rounded-full bg-surface-container overflow-hidden">
                    <div
                      className={`h-full rounded-full ${status.bar}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </section>

          <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4 lg:sticky lg:top-24">
            {activeSlot && (
              <>
                <div className="pb-3 border-b border-outline-variant/80">
                  <div className="font-label text-label-md text-primary">
                    Доступные судьи в слоте
                  </div>
                  <h2 className="mt-1 font-title text-title-lg text-on-surface tabular-nums">
                    {activeSlot.time}
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {activeSlot.subtitle} • Показаны судьи, отметившие этот интервал
                  </p>
                </div>

                {activeSlot.judges.length === 0 ? (
                  <p className="font-body text-body-md text-on-surface-variant py-4">
                    Нет судей, отметивших этот слот.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {activeSlot.judges.map((judge) => (
                      <div
                        key={judge.id}
                        className="p-3.5 rounded border border-outline-variant bg-surface-container-low/50 flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-lg text-on-surface">
                            {judge.name}
                          </span>
                          {judge.assignedPanel ? (
                            <span className="px-2 py-0.5 rounded-sm bg-lavender text-on-lavender font-label text-label-sm">
                              {judge.assignedPanel}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-sm bg-surface-container text-on-surface-variant font-label text-label-sm">
                              В резерве слота
                            </span>
                          )}
                        </div>
                        <div className="font-body text-body-sm text-on-surface-variant">
                          {judge.cityClub} • {judge.experienceLabel}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-outline-variant/80 flex justify-end">
                  <button
                    type="button"
                    onClick={() => navigate('ai-judge-allocation')}
                    className="font-label text-label-lg text-primary hover:underline inline-flex items-center gap-1.5"
                  >
                    <span>Перейти к распределению по коллегиям</span>
                    <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </OrganizerShell>
  );
}
