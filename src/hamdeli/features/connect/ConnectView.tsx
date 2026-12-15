import React, { useMemo, useState } from 'react';
import {
  Check,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  canAppearInLocalDiscovery,
  canInitiateDirectMessage,
  isMinorTier,
} from '../../domain/rules';
import type { MeditationWorldId, MindverseAppState, UserPersona } from '../../domain/types';
import { GlassButton, GlassCard, GlassInput, GlassTab } from '../../components/ds/LiquidGlass';
import { ChatExperience } from './ChatExperience';

export const ConnectView: React.FC<{
  state: MindverseAppState;
  currentUser: UserPersona;
  selectedConvId: string | null;
  onSelectConvId: (id: string | null) => void;
  onUpdateState: (updater: (prev: MindverseAppState) => MindverseAppState) => void;
  onOpenWorld: (worldId: MeditationWorldId) => void;
  onNavigateClubs: () => void;
}> = ({
  state,
  currentUser,
  selectedConvId,
  onSelectConvId,
  onUpdateState,
  onOpenWorld,
  onNavigateClubs,
}) => {
  const [segment, setSegment] = useState<'people' | 'conversations' | 'requests'>(
    selectedConvId ? 'conversations' : 'people'
  );
  const [peopleQuery, setPeopleQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState('All');
  const [dmNotice, setDmNotice] = useState<string | null>(null);

  const messageRequests = state.conversations.filter((c) => c.isRequest);
  const friendRequestUsers = (state.incomingFriendRequestIds ?? [])
    .map((id) => state.users.find((u) => u.id === id))
    .filter((u): u is UserPersona => Boolean(u));
  const clubInvites = state.clubInvites ?? [];
  const totalRequests =
    messageRequests.length + friendRequestUsers.length + clubInvites.length;

  const discoverablePeople = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase();
    return state.users.filter((u) => {
      if (u.id === currentUser.id || state.blockedUserIds.includes(u.id)) return false;
      if (isMinorTier(currentUser.ageTier) && u.ageTier === 'adult_18_plus' && u.role !== 'expert') {
        return false;
      }
      if (currentUser.ageTier === 'adult_18_plus' && isMinorTier(u.ageTier)) {
        return false;
      }
      const matchesQ =
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.interests.some((i) => i.toLowerCase().includes(q));
      const matchesLang = languageFilter === 'All' || u.languages.includes(languageFilter);
      return matchesQ && matchesLang;
    });
  }, [state.users, state.blockedUserIds, currentUser, peopleQuery, languageFilter]);

  const handleOpenMessageWithPerson = (target: UserPersona) => {
    const check = canInitiateDirectMessage(
      currentUser.ageTier,
      target.ageTier,
      state.friendIds.includes(target.id)
    );
    if (!check.allowed) {
      setDmNotice(check.reason ?? 'Direct message restricted by age-safety safeguards.');
      return;
    }
    setDmNotice(null);
    const existing = state.conversations.find((c) => !c.isGroup && c.participantId === target.id);
    if (existing) {
      onSelectConvId(existing.id);
      setSegment('conversations');
      return;
    }
    const convId = `conv-${Date.now()}`;
    onUpdateState((prev) => ({
      ...prev,
      conversations: [
        {
          id: convId,
          title: target.displayName,
          participantId: target.id,
          participantAgeTier: target.ageTier,
          isGroup: false,
          isE2EEEligible: !isMinorTier(currentUser.ageTier) && !isMinorTier(target.ageTier),
          keyFingerprint: 'A4C9 · 8012 · 55F1 · 19D4',
          unreadCount: 0,
          messages: [],
        },
        ...prev.conversations,
      ],
    }));
    onSelectConvId(convId);
    setSegment('conversations');
  };

  // Full-screen Chat mode suppresses Connect's outer segmented header cleanly
  if (segment === 'conversations' && selectedConvId) {
    return (
      <ChatExperience
        state={state}
        currentUser={currentUser}
        selectedConvId={selectedConvId}
        onSelectConvId={onSelectConvId}
        onUpdateState={onUpdateState}
        onOpenWorld={onOpenWorld}
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[var(--mv-ink-secondary)]">Human Connection</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">
            Connect cleanly, at your own pace
          </h1>
        </div>

        <GlassTab
          layoutId="connect-subtab"
          value={segment}
          onChange={(next) => {
            setSegment(next);
            if (next !== 'conversations') onSelectConvId(null);
          }}
          items={[
            { id: 'people', label: 'People' },
            {
              id: 'conversations',
              label: 'Conversations',
              count: state.conversations.filter((c) => !c.isRequest && c.unreadCount > 0).length,
            },
            { id: 'requests', label: 'Requests', count: totalRequests },
          ]}
        />
      </div>

      {dmNotice && (
        <GlassCard tier="thin" className="p-4 flex items-center justify-between gap-4 bg-amber-500/12">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{dmNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setDmNotice(null)}
            className="text-xs font-medium underline cursor-pointer"
          >
            Dismiss
          </button>
        </GlassCard>
      )}

      {/* A. PEOPLE */}
      {segment === 'people' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search
                className="w-4 h-4 text-[var(--mv-ink-secondary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <GlassInput
                value={peopleQuery}
                onChange={(e) => setPeopleQuery(e.target.value)}
                placeholder="Find people by shared interests (e.g. Mindfulness, Sleep)..."
                aria-label="Search people by interests"
                className="pl-11"
              />
            </div>

            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              aria-label="Filter by language"
              className="rounded-2xl px-4 py-2.5 text-sm bg-black/[0.04] dark:bg-white/[0.06] text-[var(--mv-ink-primary)] focus:outline-none"
            >
              <option value="All">All Languages</option>
              <option value="English">English</option>
              <option value="Persian">Persian</option>
              <option value="French">French</option>
            </select>
          </div>

          {isMinorTier(currentUser.ageTier) && (
            <GlassCard tier="thin" className="p-4 flex items-center gap-2.5 text-xs text-[var(--mv-ink-secondary)]">
              <ShieldCheck className="w-4 h-4 text-[#6cc4a1] shrink-0" aria-hidden="true" />
              <span>
                Youth protection active: approximate location discovery is off and unverified adults are hidden.
              </span>
            </GlassCard>
          )}

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {discoverablePeople.map((person) => {
              const isFriend = state.friendIds.includes(person.id);
              const sharedInterests = person.interests.filter((i) =>
                currentUser.interests.includes(i)
              );
              const regionVisible = canAppearInLocalDiscovery(person.ageTier, person.approxRegion);

              return (
                <GlassCard
                  key={person.id}
                  tilt={!state.calmMode}
                  calmMode={state.calmMode}
                  className="p-6 flex flex-col justify-between space-y-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center gap-3.5">
                      <div
                        className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-semibold text-[#030407] shrink-0"
                        style={{
                          background: `radial-gradient(circle at 30% 30%, #ffffff, ${person.avatarColor})`,
                        }}
                      >
                        {person.displayName
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((p) => p[0])
                          .join('')}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h2 className="font-semibold text-base truncate">{person.displayName}</h2>
                          {person.verifiedExpertBadge && (
                            <Sparkles className="w-3.5 h-3.5 text-[#6cc4a1] shrink-0" aria-hidden="true" />
                          )}
                        </div>
                        <p className="text-xs text-[var(--mv-ink-secondary)] truncate">
                          {isFriend ? 'Mutual connection' : `@${person.handle}`}
                          {regionVisible && person.approxRegion ? ` · ${person.approxRegion}` : ''}
                        </p>
                      </div>
                    </div>

                    <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
                      {person.bio}
                    </p>

                    <div className="text-xs text-[#1a5b92] dark:text-[#7cc6ee]">
                      {sharedInterests.length > 0
                        ? `Shared: ${sharedInterests.join(' · ')}`
                        : person.interests.join(' · ')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <GlassButton
                      size="sm"
                      variant={isFriend ? 'secondary' : 'primary'}
                      className="flex-1"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          friendIds: isFriend
                            ? prev.friendIds.filter((id) => id !== person.id)
                            : [...prev.friendIds, person.id],
                        }))
                      }
                    >
                      {isFriend ? <Check className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                      {isFriend ? 'Connected' : 'Add Friend'}
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      onClick={() => handleOpenMessageWithPerson(person)}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Message
                    </GlassButton>
                  </div>
                </GlassCard>
              );
            })}
          </div>
        </div>
      )}

      {/* B. CONVERSATIONS INBOX */}
      {segment === 'conversations' && (
        <ChatExperience
          state={state}
          currentUser={currentUser}
          selectedConvId={selectedConvId}
          onSelectConvId={onSelectConvId}
          onUpdateState={onUpdateState}
          onOpenWorld={onOpenWorld}
        />
      )}

      {/* C. REQUESTS (Friend Requests · Message Requests · Club Invitations) */}
      {segment === 'requests' && (
        <div className="grid lg:grid-cols-3 gap-5">
          {/* Friend Requests */}
          <GlassCard className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <UserCheck className="w-4 h-4 text-[#7cc6ee]" aria-hidden="true" />
              <span>Friend Requests ({friendRequestUsers.length})</span>
            </div>
            {friendRequestUsers.length === 0 ? (
              <p className="text-xs text-[var(--mv-ink-secondary)]">No pending friend requests.</p>
            ) : (
              friendRequestUsers.map((u) => (
                <div key={u.id} className="p-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] space-y-3">
                  <div>
                    <div className="text-sm font-semibold">{u.displayName}</div>
                    <div className="text-xs text-[var(--mv-ink-secondary)] line-clamp-2 mt-0.5">
                      {u.bio}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <GlassButton
                      size="sm"
                      variant="primary"
                      className="flex-1"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          friendIds: prev.friendIds.includes(u.id)
                            ? prev.friendIds
                            : [...prev.friendIds, u.id],
                          incomingFriendRequestIds: (prev.incomingFriendRequestIds ?? []).filter(
                            (id) => id !== u.id
                          ),
                        }))
                      }
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          incomingFriendRequestIds: (prev.incomingFriendRequestIds ?? []).filter(
                            (id) => id !== u.id
                          ),
                        }))
                      }
                    >
                      <X className="w-3.5 h-3.5" />
                    </GlassButton>
                  </div>
                </div>
              ))
            )}
          </GlassCard>

          {/* Message Requests */}
          <GlassCard className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <MessageCircle className="w-4 h-4 text-[#6cc4a1]" aria-hidden="true" />
              <span>Message Requests ({messageRequests.length})</span>
            </div>
            {messageRequests.length === 0 ? (
              <p className="text-xs text-[var(--mv-ink-secondary)]">No pending message requests.</p>
            ) : (
              messageRequests.map((req) => (
                <div key={req.id} className="p-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] space-y-3">
                  <div>
                    <div className="text-sm font-semibold">{req.title}</div>
                    <p className="text-xs text-[var(--mv-ink-secondary)] line-clamp-2 mt-0.5">
                      {req.messages[req.messages.length - 1]?.body}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <GlassButton
                      size="sm"
                      variant="primary"
                      className="flex-1"
                      onClick={() => {
                        onUpdateState((prev) => ({
                          ...prev,
                          conversations: prev.conversations.map((c) =>
                            c.id === req.id ? { ...c, isRequest: false, unreadCount: 0 } : c
                          ),
                        }));
                        onSelectConvId(req.id);
                        setSegment('conversations');
                      }}
                    >
                      Open Chat
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          conversations: prev.conversations.filter((c) => c.id !== req.id),
                        }))
                      }
                    >
                      Decline
                    </GlassButton>
                  </div>
                </div>
              ))
            )}
          </GlassCard>

          {/* Club Invitations */}
          <GlassCard className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Users className="w-4 h-4 text-[#e9b86b]" aria-hidden="true" />
              <span>Club Invitations ({clubInvites.length})</span>
            </div>
            {clubInvites.length === 0 ? (
              <p className="text-xs text-[var(--mv-ink-secondary)]">No pending club invitations.</p>
            ) : (
              clubInvites.map((inv) => (
                <div key={inv.id} className="p-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] space-y-3">
                  <div>
                    <div className="text-sm font-semibold">{inv.clubName}</div>
                    <div className="text-xs text-[var(--mv-ink-secondary)] mt-0.5">
                      Invited by {inv.invitedBy} · {inv.createdAt}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <GlassButton
                      size="sm"
                      variant="primary"
                      className="flex-1"
                      onClick={() => {
                        onUpdateState((prev) => ({
                          ...prev,
                          clubs: prev.clubs.map((c) =>
                            c.id === inv.clubId
                              ? { ...c, joined: true, myRole: 'member', memberCount: c.memberCount + 1 }
                              : c
                          ),
                          clubInvites: (prev.clubInvites ?? []).filter((x) => x.id !== inv.id),
                        }));
                        onNavigateClubs();
                      }}
                    >
                      Join Club
                    </GlassButton>
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        onUpdateState((prev) => ({
                          ...prev,
                          clubInvites: (prev.clubInvites ?? []).filter((x) => x.id !== inv.id),
                        }))
                      }
                    >
                      Decline
                    </GlassButton>
                  </div>
                </div>
              ))
            )}
          </GlassCard>
        </div>
      )}
    </div>
  );
};
