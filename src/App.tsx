import { useCallback, useState } from 'react';
import { LoginGate } from './components/auth/LoginGate';
import { AdminShell } from './components/layout/AdminShell';
import { AiChatbotsModule } from './components/modules/AiChatbotsModule';
import { AppUpdateModule } from './components/modules/AppUpdateModule';
import { CallsModule } from './components/modules/CallsModule';
import { CategoriesModule } from './components/modules/CategoriesModule';
import { ChatsModule } from './components/modules/ChatsModule';
import { DbExplorerModule } from './components/modules/DbExplorerModule';
import { GiftsStoreModule } from './components/modules/GiftsStoreModule';
import { HostsModule } from './components/modules/HostsModule';
import { LikesModule } from './components/modules/LikesModule';
import { MediaBannersModule } from './components/modules/MediaBannersModule';
import { MonetizationModule } from './components/modules/MonetizationModule';
import { OverviewModule } from './components/modules/OverviewModule';
import { PushCenterModule } from './components/modules/PushCenterModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { TransactionsModule } from './components/modules/TransactionsModule';
import { UsersModule } from './components/modules/UsersModule';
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

  if (!isAuthenticated) {
    return <LoginGate />;
  }

  return (
    <FirebaseDataProvider enabled={isAuthenticated}>
      <AdminShell activeModule={activeModule} onSelectModule={setActiveModule}>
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
          <MonetizationModule onOpenRawJson={setRawJsonTarget} />
        )}
        {activeModule === 'giftsStore' && (
          <GiftsStoreModule
            onOpenRawJson={setRawJsonTarget}
            onPreviewImage={setLightboxImage}
          />
        )}
        {activeModule === 'hosts' && (
          <HostsModule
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
