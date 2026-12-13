import { AppProvider, useApp } from './context/AppContext';
import { AIJudgeAllocationScreen } from './screens/AIJudgeAllocationScreen';
import { ApplicationDetailScreen } from './screens/ApplicationDetailScreen';
import { ApplicationsManagementScreen } from './screens/ApplicationsManagementScreen';
import { CompetitionDetailScreen } from './screens/CompetitionDetailScreen';
import { CompetitionsCatalogScreen } from './screens/CompetitionsCatalogScreen';
import { ConfirmationTrackingScreen } from './screens/ConfirmationTrackingScreen';
import { JudgeAssignmentDetailsScreen } from './screens/JudgeAssignmentDetailsScreen';
import { JudgeAvailabilityScreen } from './screens/JudgeAvailabilityScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MyApplicationsScreen } from './screens/MyApplicationsScreen';
import { OrganizerCompetitionsScreen } from './screens/OrganizerCompetitionsScreen';
import { OrganizerOverviewScreen } from './screens/OrganizerOverviewScreen';
import { RegistrationConfirmationScreen } from './screens/RegistrationConfirmationScreen';
import { RegistrationFormScreen } from './screens/RegistrationFormScreen';

function ScreenRouter() {
  const { currentScreen, toastMessage, clearToast, loading, loadError, competitions } = useApp();
  if (loading || loadError) return <main className="p-8 font-body" role="status">{loadError || 'Загрузка…'}</main>;
  if (!competitions.length && !['login', 'competitions', 'organizer-competitions', 'my-applications'].includes(currentScreen)) {
    return <main className="p-8 font-body">В каталоге пока нет соревнований.</main>;
  }

  const renderScreen = () => {
    switch (currentScreen) {
      case 'login':
        return <LoginScreen />;
      case 'competitions':
        return <CompetitionsCatalogScreen />;
      case 'competition-detail':
        return <CompetitionDetailScreen />;
      case 'registration-form':
        return <RegistrationFormScreen />;
      case 'registration-confirmation':
        return <RegistrationConfirmationScreen />;
      case 'my-applications':
        return <MyApplicationsScreen />;
      case 'application-detail':
        return <ApplicationDetailScreen />;
      case 'organizer-competitions':
        return <OrganizerCompetitionsScreen />;
      case 'organizer-overview':
        return <OrganizerOverviewScreen />;
      case 'applications-management':
        return <ApplicationsManagementScreen />;
      case 'judge-availability':
        return <JudgeAvailabilityScreen />;
      case 'ai-judge-allocation':
        return <AIJudgeAllocationScreen />;
      case 'judge-assignment-details':
        return <JudgeAssignmentDetailsScreen />;
      case 'confirmation-tracking':
        return <ConfirmationTrackingScreen />;
      default:
        return <LoginScreen />;
    }
  };

  return (
    <>
      {renderScreen()}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-md bg-indigo-deep text-on-primary rounded-lg px-4 py-3 shadow-lg border border-primary/30 flex items-center gap-3"
        >
          <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
            check_circle
          </span>
          <span className="font-body text-body-sm">{toastMessage}</span>
          <button
            type="button"
            onClick={clearToast}
            aria-label="Закрыть уведомление"
            className="p-1 rounded hover:bg-white/10 shrink-0"
          >
            <span className="material-symbols-outlined text-body-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <ScreenRouter />
    </AppProvider>
  );
}
