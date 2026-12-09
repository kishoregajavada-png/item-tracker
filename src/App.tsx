import { Header } from "./components/Header";
import { ToastContainer } from "./components/ToastContainer";
import { DetectiveProvider } from "./store/DetectiveContext";
import { useDetective } from "./store/context";
import { DetectiveMatchesView } from "./views/DetectiveMatchesView";
import { RecoveryTrackerView } from "./views/RecoveryTrackerView";
import { ReportItemView } from "./views/ReportItemView";
import { VerificationView } from "./views/VerificationView";

function ActivePanel() {
  const { state } = useDetective();

  return (
    <main className="app-main">
      <div
        id={`panel-${state.activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${state.activeTab}`}
      >
        {state.activeTab === "report" && <ReportItemView />}
        {state.activeTab === "matches" && <DetectiveMatchesView />}
        {state.activeTab === "verification" && <VerificationView />}
        {state.activeTab === "tracker" && <RecoveryTrackerView />}
      </div>
    </main>
  );
}

export default function App() {
  return (
    <DetectiveProvider>
      <div className="app-shell">
        <Header />
        <ActivePanel />
        <ToastContainer />
      </div>
    </DetectiveProvider>
  );
}
