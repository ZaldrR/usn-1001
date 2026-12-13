import React, { useEffect, useState } from 'react';
import { ParticipantShell } from '../components/ParticipantShell';
import { useApp } from '../context/AppContext';
import { RoleName, UserProfile } from '../types/tournament';

export function RegistrationFormScreen() {
  const {
    competitions,
    registrationDraft,
    userProfile,
    participantApplications,
    openCompetitionDetail,
    openApplicationDetail,
    submitApplication,
    busy,
  } = useApp();

  const comp =
    competitions.find((c) => c.id === registrationDraft.competitionId) ?? competitions[0];
  const editingApp = registrationDraft.editingApplicationId
    ? participantApplications.find((a) => a.id === registrationDraft.editingApplicationId)
    : undefined;

  // Step 1: Role selection (never preselected for new applications)
  const [step, setStep] = useState<1 | 2>(editingApp ? 2 : 1);
  const [selectedRole, setSelectedRole] = useState<RoleName | null>(
    editingApp ? editingApp.role : null
  );

  // Step 2: Form fields (time slots and consent are NEVER preselected for new applications)
  const [formProfile, setFormProfile] = useState<UserProfile>(userProfile);
  const [selectedSlots, setSelectedSlots] = useState<string[]>(
    editingApp ? (editingApp.slotIds ?? []) : []
  );
  const [partnerName, setPartnerName] = useState(editingApp?.partnerName ?? '');
  const [playerToSecond, setPlayerToSecond] = useState(editingApp?.playerToSecond ?? '');
  const [additionalInfo, setAdditionalInfo] = useState(editingApp?.additionalInfo ?? '');
  const [consent, setConsent] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setFormProfile(editingApp?.profileSnapshot ?? userProfile);
    if (editingApp) {
      setStep(2);
      setSelectedRole(editingApp.role);
      setSelectedSlots(editingApp.slotIds ?? []);
      setPartnerName(editingApp.partnerName ?? '');
      setPlayerToSecond(editingApp.playerToSecond ?? '');
      setAdditionalInfo(editingApp.additionalInfo ?? '');
      setConsent(false);
    } else {
      setStep(1);
      setSelectedRole(null);
      setSelectedSlots([]);
      setPartnerName('');
      setPlayerToSecond('');
      setAdditionalInfo('');
      setConsent(false);
    }
    setFormError(null);
  }, [comp.id, editingApp, userProfile]);

  const toggleSlot = (slotId: string) => {
    setSelectedSlots((prev) =>
      prev.includes(slotId) ? prev.filter((s) => s !== slotId) : [...prev, slotId]
    );
  };

  const handleProceedToStep2 = () => {
    if (!selectedRole) {
      setFormError('Выберите роль для участия в соревновании.');
      return;
    }
    setFormError(null);
    setStep(2);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!selectedRole) {
      setFormError('Сначала выберите роль участия.');
      setStep(1);
      return;
    }

    if (!formProfile.lastName.trim() || !formProfile.firstName.trim() || !formProfile.email.trim()) {
      setFormError('Заполните обязательные поля личных данных.');
      return;
    }

    if (selectedRole === 'Судья' && selectedSlots.length === 0) {
      setFormError('Выберите хотя бы один доступный временной слот для судейства.');
      return;
    }

    if (selectedRole === 'Игрок (пара)' && !partnerName.trim()) {
      setFormError('Укажите email напарника для командного участия.');
      return;
    }

    if (selectedRole === 'Секундант' && !playerToSecond.trim()) {
      setFormError('Укажите игрока, для которого вы регистрируетесь секундантом.');
      return;
    }

    if (!consent) {
      setFormError('Необходимо подтвердить согласие на обработку персональных данных и съёмку.');
      return;
    }

    submitApplication({
      competitionId: comp.id,
      role: selectedRole,
      slots: selectedRole === 'Судья' ? selectedSlots : [],
      partnerName: selectedRole === 'Игрок (пара)' ? partnerName : undefined,
      playerToSecond: selectedRole === 'Секундант' ? playerToSecond : undefined,
      additionalInfo: additionalInfo.trim() ? additionalInfo : undefined,
      editingApplicationId: registrationDraft.editingApplicationId,
      profile: formProfile,
    });

  };

  if (editingApp) {
    return (
      <ParticipantShell activeNav="my-applications">
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
          <button type="button" onClick={() => openApplicationDetail(editingApp.id)}
            className="self-start text-primary font-label text-label-lg">← К заявке</button>
          <h1 className="font-headline text-headline-lg">Редактирование заявки — {comp.shortTitle}</h1>
          <form className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6 flex flex-col gap-4"
            onSubmit={event => {
              event.preventDefault();
              submitApplication({competitionId: comp.id, role: editingApp.role, slots: editingApp.slotIds ?? [],
                profile: editingApp.profileSnapshot, additionalInfo, editingApplicationId: editingApp.id});
            }}>
            <p className="font-body text-body-md">Роль: {editingApp.role} · {editingApp.status}</p>
            <p className="font-body text-body-md text-on-surface-variant">Изменить можно только дополнительную информацию.</p>
            <label className="flex flex-col gap-2 font-label text-label-md">
              Дополнительная информация
              <textarea value={additionalInfo} onChange={event => setAdditionalInfo(event.target.value)} rows={5}
                className="w-full rounded border border-outline-variant px-3.5 py-2.5 font-body text-body-md" />
            </label>
            <div className="flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => openApplicationDetail(editingApp.id)}
                className="rounded border border-outline-variant px-4 py-2 font-label text-label-lg">Отмена</button>
              <button type="submit" disabled={busy} className="rounded bg-primary px-4 py-2 text-on-primary font-label text-label-lg disabled:opacity-50">Сохранить изменения</button>
            </div>
          </form>
        </main>
      </ParticipantShell>
    );
  }

  return (
    <ParticipantShell activeNav="competitions">
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10 flex flex-col gap-8">
        {/* Breadcrumb & Title */}
        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={() => openCompetitionDetail(comp.id)}
            className="inline-flex items-center gap-1.5 text-primary hover:underline self-start"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span className="font-label text-label-lg">
              К описанию турнира «{comp.shortTitle}»
            </span>
          </button>
          <div className="flex flex-col gap-1.5">
            <h1 className="font-headline text-headline-lg text-on-surface text-balance">
              {editingApp
                ? `Редактирование заявки — ${comp.shortTitle}`
                : `Регистрация на ${comp.shortTitle}`}
            </h1>
            <p className="font-body text-body-md text-on-surface-variant tabular-nums">
              {comp.dates} • Формат: {comp.formatLabel}
              {selectedRole ? ` • Роль: ${selectedRole}` : ''}
            </p>
          </div>
        </div>

        {/* Sequential 3-Step Indicator */}
        <nav
          aria-label="Шаги регистрации"
          className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 md:p-5"
        >
          <ol className="grid grid-cols-3 gap-4">
            <li className="flex items-center gap-3">
              {step === 2 ? (
                <span className="w-8 h-8 rounded-full bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    check
                  </span>
                </span>
              ) : (
                <span className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-label text-label-md shrink-0 tabular-nums">
                  1
                </span>
              )}
              <div className="flex flex-col">
                <span
                  className={`font-label text-label-md ${
                    step === 1 ? 'text-primary' : 'text-on-surface'
                  }`}
                >
                  1. Выбор роли
                </span>
                <span className="font-body text-body-sm text-on-surface-variant hidden sm:inline">
                  {selectedRole ?? 'Не выбрана'}
                </span>
              </div>
            </li>

            <li className="flex items-center gap-3">
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center font-label text-label-md shrink-0 tabular-nums ${
                  step === 2
                    ? 'bg-primary-container text-on-primary-container'
                    : 'bg-surface-container text-on-surface-variant'
                }`}
              >
                2
              </span>
              <div className="flex flex-col">
                <span
                  className={`font-label text-label-md ${
                    step === 2 ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  2. Анкета и параметры
                </span>
                <span className="font-body text-body-sm text-on-surface-variant hidden sm:inline">
                  Данные и согласие
                </span>
              </div>
            </li>

            <li className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center font-label text-label-md shrink-0 tabular-nums">
                3
              </span>
              <div className="flex flex-col">
                <span className="font-label text-label-md text-on-surface-variant">
                  3. Подтверждение
                </span>
                <span className="font-body text-body-sm text-on-surface-variant hidden sm:inline">
                  Отправка заявки
                </span>
              </div>
            </li>
          </ol>
        </nav>

        {/* STEP 1: Role Selection (no preselected role) */}
        {step === 1 && (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-6">
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-title-lg text-on-surface">
                Шаг 1. Выберите роль для участия
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                От выбранной роли зависит набор полей анкеты. Выберите одну роль из доступных для
                турнира «{comp.shortTitle}».
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {comp.roles.map((roleOpt) => {
                const isSelected = selectedRole === roleOpt.role;
                return (
                  <button
                    key={roleOpt.id}
                    type="button"
                    onClick={() => {
                      setSelectedRole(roleOpt.role);
                      setFormError(null);
                    }}
                    className={`text-left p-5 rounded-lg flex flex-col gap-3 transition-colors duration-state-change ${
                      isSelected
                        ? 'border-2 border-primary bg-lavender'
                        : 'border border-outline-variant bg-surface-container-lowest hover:border-primary'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`material-symbols-outlined text-title-lg ${
                            isSelected ? 'text-primary' : 'text-on-surface-variant'
                          }`}
                          aria-hidden="true"
                        >
                          {roleOpt.icon}
                        </span>
                        <span className="font-title text-title-md text-on-surface">
                          {roleOpt.role}
                        </span>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                          isSelected ? 'border-primary bg-primary' : 'border-outline'
                        }`}
                      >
                        {isSelected && <span className="w-2 h-2 rounded-full bg-on-primary" />}
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant text-pretty">
                      {roleOpt.description}
                    </p>
                    <span className="font-label text-label-md text-secondary">
                      {roleOpt.badgeText}
                    </span>
                  </button>
                );
              })}
            </div>

            {formError && (
              <div className="bg-error-container border border-outline-variant rounded-lg p-4 flex items-center gap-3 text-on-error-container">
                <span className="material-symbols-outlined text-title-md text-error">error</span>
                <span className="font-label text-label-md">{formError}</span>
              </div>
            )}

            <div className="pt-4 border-t border-outline-variant flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => openCompetitionDetail(comp.id)}
                className="px-4 py-2.5 rounded border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={handleProceedToStep2}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg transition-colors duration-state-change"
              >
                <span>Продолжить к анкете</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </section>
        )}

        {/* STEP 2: Questionnaire & Role-Specific Fields */}
        {step === 2 && selectedRole && (
          <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
            {/* Selected Role Summary + Back to Step 1 */}
            <div className="bg-lavender border border-outline-variant rounded-lg p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span
                  className="material-symbols-outlined text-primary mt-0.5 shrink-0"
                  aria-hidden="true"
                >
                  badge
                </span>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-on-lavender">
                    Выбранная роль: {selectedRole}
                  </span>
                  <span className="font-body text-body-sm text-on-lavender">
                    Проверьте данные профиля и при необходимости исправьте их.
                  </span>
                </div>
              </div>
              {!editingApp && (
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setFormError(null);
                  }}
                  className="px-3.5 py-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-md shrink-0 self-start sm:self-auto"
                >
                  Изменить роль
                </button>
              )}
            </div>

            {/* Section 1: Personal Info */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-5">
              <h2 className="font-title text-title-lg text-on-surface">Личные данные</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Фамилия *</span>
                  <input
                    type="text"
                    value={formProfile.lastName}
                    onChange={(e) =>
                      setFormProfile({ ...formProfile, lastName: e.target.value })
                    }
                    required
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Имя *</span>
                  <input
                    type="text"
                    value={formProfile.firstName}
                    onChange={(e) =>
                      setFormProfile({ ...formProfile, firstName: e.target.value })
                    }
                    required
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Отчество</span>
                  <input
                    type="text"
                    value={formProfile.middleName}
                    onChange={(e) =>
                      setFormProfile({ ...formProfile, middleName: e.target.value })
                    }
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Email *</span>
                  <input
                    type="email"
                    value={formProfile.email}
                    readOnly
                    required
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Телефон *</span>
                  <input
                    type="tel"
                    value={formProfile.phone}
                    onChange={(e) => setFormProfile({ ...formProfile, phone: e.target.value })}
                    required
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
              </div>
            </section>

            {/* Section 2: Professional Background */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-5">
              <h2 className="font-title text-title-lg text-on-surface">
                Профессиональный профиль и клуб
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Страна *</span>
                  <input
                    type="text"
                    value={formProfile.country}
                    onChange={(e) => setFormProfile({ ...formProfile, country: e.target.value })}
                    required
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Город *</span>
                  <input
                    type="text"
                    value={formProfile.city}
                    onChange={(e) => setFormProfile({ ...formProfile, city: e.target.value })}
                    required
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Клуб / школа</span>
                  <input
                    type="text"
                    value={formProfile.club}
                    onChange={(e) => setFormProfile({ ...formProfile, club: e.target.value })}
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Должность *</span>
                  <input
                    type="text"
                    value={formProfile.position}
                    onChange={(e) => setFormProfile({ ...formProfile, position: e.target.value })}
                    required
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">Компания *</span>
                  <input
                    type="text"
                    value={formProfile.company}
                    onChange={(e) => setFormProfile({ ...formProfile, company: e.target.value })}
                    required
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
              </div>
            </section>

            {/* Section 3: Role-specific Fields */}
            {selectedRole === 'Судья' ? (
              <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-5">
                <div className="flex flex-col gap-1">
                  <h2 className="font-title text-title-lg text-on-surface">
                    Доступные временные слоты для судейства *
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant text-pretty">
                    Отметьте все интервалы, в которые вы готовы судить. Изначально ни один слот не
                    выбран — отметьте подходящее время вручную.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {comp.judgeSlots.map((slot) => {
                    const checked = selectedSlots.includes(slot.id);
                    return (
                      <label
                        key={slot.id}
                        className={`flex items-center justify-between p-4 rounded-md cursor-pointer transition-colors duration-state-change ${
                          checked
                            ? 'border-2 border-primary bg-lavender'
                            : 'border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSlot(slot.id)}
                            className="w-5 h-5 rounded border-outline-variant text-primary focus:ring-primary"
                          />
                          <div className="flex flex-col">
                            <span
                              className={`font-mono text-mono-md tabular-nums ${
                                checked ? 'text-on-lavender' : 'text-on-surface'
                              }`}
                            >
                              {slot.label}
                            </span>
                            <span
                              className={`font-body text-body-sm ${
                                checked ? 'text-on-lavender' : 'text-on-surface-variant'
                              }`}
                            >
                              {slot.subtitle}
                            </span>
                          </div>
                        </div>

                        {checked ? (
                          <span className="font-label text-label-md text-primary whitespace-nowrap">
                            Выбрано
                          </span>
                        ) : slot.urgent ? (
                          <span className="font-label text-label-md text-warning whitespace-nowrap">
                            Нужны судьи
                          </span>
                        ) : null}
                      </label>
                    );
                  })}
                </div>

                <label className="flex flex-col gap-1.5 pt-2">
                  <span className="font-label text-label-md text-on-surface">
                    Дополнительная информация
                  </span>
                  <textarea
                    rows={3}
                    value={additionalInfo}
                    onChange={(e) => setAdditionalInfo(e.target.value)}
                    placeholder="Укажите возможные конфликты интересов (например, сотрудники вашей компании или ученики)..."
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
              </section>
            ) : (
              <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-5">
                <h2 className="font-title text-title-lg text-on-surface">
                  Параметры участия ({selectedRole})
                </h2>

                {selectedRole === 'Игрок (пара)' && (
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">
                      ФИО или email напарника *
                    </span>
                    <input
                      type="text"
                      value={partnerName}
                      onChange={(e) => setPartnerName(e.target.value)}
                      placeholder="Например: Алексей Морозов (a.morozov@company.ru)"
                      className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    />
                  </label>
                )}

                {selectedRole === 'Секундант' && (
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-on-surface">
                      Игрок для секундирования *
                    </span>
                    <input
                      type="text"
                      value={playerToSecond}
                      onChange={(e) => setPlayerToSecond(e.target.value)}
                      placeholder="Email игрока, которому вы помогаете на турнире"
                      className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    />
                  </label>
                )}

                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-on-surface">
                    Дополнительная информация
                  </span>
                  <textarea
                    rows={3}
                    value={additionalInfo}
                    onChange={(e) => setAdditionalInfo(e.target.value)}
                    placeholder="Пожелания по организации или примечания для оргкомитета (необязательно)..."
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  />
                </label>
              </section>
            )}

            {formError && (
              <div className="bg-error-container border border-outline-variant rounded-lg p-4 flex items-center gap-3 text-on-error-container">
                <span className="material-symbols-outlined text-title-md text-error" aria-hidden="true">
                  error
                </span>
                <span className="font-label text-label-md">{formError}</span>
              </div>
            )}

            {/* Explicit Consent & Submit (NOT preselected) */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <label className="flex items-start gap-3 cursor-pointer max-w-xl">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 w-5 h-5 rounded border-outline-variant text-primary focus:ring-primary"
                />
                <span className="font-body text-body-md text-on-surface text-pretty">
                  Я даю согласие на обработку персональных данных и фото-/видеосъёмку во время
                  проведения турнира в соответствии с правилами USN. *
                </span>
              </label>

              <button
                type="submit" disabled={busy}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change shrink-0 whitespace-nowrap"
              >
                <span className="font-label text-label-lg">
                  {editingApp ? 'Сохранить заявку' : 'Отправить заявку'}
                </span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  send
                </span>
              </button>
            </section>
          </form>
        )}
      </main>
    </ParticipantShell>
  );
}
