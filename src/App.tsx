import { useCallback, useState } from 'react';
import { LoginGate } from './components/auth/LoginGate';
import { AdminShell } from './components/layout/AdminShell';
import type { RequestNotificationCategory } from './components/layout/RequestNotificationsBell';
import { AiChatbotsModule } from './components/modules/AiChatbotsModule';
import { AppUpdateModule } from './components/modules/AppUpdateModule';
import { CallsModule } from './components/modules/CallsModule';
import { CategoriesModule } from './components/modules/CategoriesModule';
import { ChatsModule } from './components/modules/ChatsModule';
import { CommunitiesModule } from './components/modules/CommunitiesModule';
import { DbExplorerModule } from './components/modules/DbExplorerModule';
import { EconomySettingsModule } from './components/modules/EconomySettingsModule';
import { GiftsStoreModule } from './components/modules/GiftsStoreModule';
import { HostsModule } from './components/modules/HostsModule';
import { LikesModule } from './components/modules/LikesModule';
import { LiveMeetingsModule } from './components/modules/LiveMeetingsModule';
import { MediaBannersModule } from './components/modules/MediaBannersModule';
import { MeetingAuditModule } from './components/modules/MeetingAuditModule';
import { MonetizationModule } from './components/modules/MonetizationModule';
import { OverviewModule } from './components/modules/OverviewModule';
import { PushCenterModule } from './components/modules/PushCenterModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { TransactionsModule } from './components/modules/TransactionsModule';
import { UsersModule } from './components/modules/UsersModule';
import { WithdrawalsModule } from './components/modules/WithdrawalsModule';
import { LightboxModal } from './components/ui/LightboxModal';
import { RawJsonDrawer } from './components/ui/RawJsonDrawer';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FirebaseDataProvider } from './context/FirebaseDataContext';
import { ToastProvider } from './context/ToastContext';
import type { ModuleKey, RawJsonTarget } from './types/honybee';

function AdminWorkspace() {
  const { token, admin } = useAuth();
  const isAuthenticated = Boolean(token && admin);

  const [activeModule, setActiveModule] = useState<ModuleKey>('overview');
  const [hostsTargetSubTab, setHostsTargetSubTab] = useState<'applications' | 'payouts' | null>(null);
  const [activeHostsSubTab, setActiveHostsSubTab] = useState<string>('dutySalary');
  const [focusRechargesSignal, setFocusRechargesSignal] = useState(0);
  const [inspectUid, setInspectUid] = useState<string | null>(null);
  const [inspectChatId, setInspectChatId] = useState<string | null>(null);
  const [rawJsonTarget, setRawJsonTarget] = useState<RawJsonTarget | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; caption?: string } | null>(
    null
  );

  const handleJumpToUser = useCallback((uid: string) => {
    setInspectUid(uid);
    setActiveModule('users');
  }, []);

  const handleJumpToChat = useCallback((chatId: string) => {
    setInspectChatId(chatId);
    setActiveModule('chats');
  }, []);

  const handleJumpToRequest = useCallback((category: RequestNotificationCategory) => {
    if (category === 'host') {
      setHostsTargetSubTab('applications');
      setActiveHostsSubTab('applications');
      setActiveModule('hosts');
    } else if (category === 'withdrawal') {
      setActiveModule('withdrawals');
    } else if (category === 'payment') {
      setActiveModule('monetization');
      setFocusRechargesSignal((n) => n + 1);
    }
  }, []);

  const handleSelectModule = useCallback(
    (mod: ModuleKey) => {
      if (mod === 'hosts' && activeHostsSubTab === 'payouts') {
        setHostsTargetSubTab('applications');
        setActiveHostsSubTab('applications');
      }
      setActiveModule(mod);
    },
    [activeHostsSubTab]
  );

  if (!isAuthenticated) {
    return <LoginGate />;
  }

  return (
    <FirebaseDataProvider enabled={isAuthenticated}>
      <AdminShell
        activeModule={activeModule}
        activeHostsSubTab={activeHostsSubTab}
        onSelectModule={handleSelectModule}
        onJumpToRequest={handleJumpToRequest}
      >
        {activeModule === 'overview' && (
          <OverviewModule
            onNavigate={setActiveModule}
            onInspectUser={handleJumpToUser}
          />
        )}
        {activeModule === 'users' && (
          <UsersModule
            initialInspectUid={inspectUid}
            onClearInspectUid={() => setInspectUid(null)}
            onOpenRawJson={setRawJsonTarget}
            onPreviewImage={setLightboxImage}
          />
        )}
        {activeModule === 'aiChatbots' && (
          <AiChatbotsModule
            onOpenRawJson={setRawJsonTarget}
            onPreviewImage={setLightboxImage}
          />
        )}
        {activeModule === 'categories' && (
          <CategoriesModule onOpenRawJson={setRawJsonTarget} />
        )}
        {activeModule === 'monetization' && (
          <MonetizationModule
            onOpenRawJson={setRawJsonTarget}
            focusRechargesSignal={focusRechargesSignal}
          />
        )}
        {activeModule === 'economySettings' && (
          <EconomySettingsModule onPreviewImage={setLightboxImage} />
        )}
        {activeModule === 'meetingAudit' && (
          <MeetingAuditModule onInspectUser={handleJumpToUser} />
        )}
        {activeModule === 'withdrawals' && (
          <WithdrawalsModule onInspectUser={handleJumpToUser} />
        )}
        {activeModule === 'giftsStore' && (
          <GiftsStoreModule
            onOpenRawJson={setRawJsonTarget}
            onPreviewImage={setLightboxImage}
          />
        )}
        {activeModule === 'hosts' && (
          <HostsModule
            initialSubTab={hostsTargetSubTab}
            onClearInitialSubTab={() => setHostsTargetSubTab(null)}
            onSubTabChange={setActiveHostsSubTab}
            onInspectUser={handleJumpToUser}
            onOpenRawJson={setRawJsonTarget}
            onPreviewImage={setLightboxImage}
          />
        )}
        {activeModule === 'chats' && (
          <ChatsModule
            initialChatId={inspectChatId}
            onClearInitialChat={() => setInspectChatId(null)}
            onOpenRawJson={setRawJsonTarget}
            onPreviewImage={setLightboxImage}
          />
        )}
        {activeModule === 'likes' && (
          <LikesModule
            onInspectUser={handleJumpToUser}
            onOpenRawJson={setRawJsonTarget}
          />
        )}
        {activeModule === 'transactions' && (
          <TransactionsModule onOpenRawJson={setRawJsonTarget} />
        )}
        {activeModule === 'calls' && (
          <CallsModule onOpenRawJson={setRawJsonTarget} />
        )}
        {activeModule === 'communities' && (
          <CommunitiesModule onInspectUser={handleJumpToUser} />
        )}
        {activeModule === 'liveMeetings' && (
          <LiveMeetingsModule onInspectUser={handleJumpToUser} />
        )}
        {activeModule === 'media' && (
          <MediaBannersModule
            onPreviewImage={setLightboxImage}
            onJumpToUser={handleJumpToUser}
            onJumpToChat={handleJumpToChat}
          />
        )}
        {activeModule === 'push' && <PushCenterModule />}
        {activeModule === 'appUpdate' && <AppUpdateModule />}
        {activeModule === 'dbExplorer' && (
          <DbExplorerModule onOpenRawJson={setRawJsonTarget} />
        )}
        {activeModule === 'settings' && (
          <SettingsModule onOpenRawJson={setRawJsonTarget} />
        )}
      </AdminShell>

      <RawJsonDrawer target={rawJsonTarget} onClose={() => setRawJsonTarget(null)} />
      <LightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </FirebaseDataProvider>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AdminWorkspace />
      </AuthProvider>
    </ToastProvider>
  );
}
