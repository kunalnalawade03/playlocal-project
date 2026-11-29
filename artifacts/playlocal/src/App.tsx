import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type ChangeEvent } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Link, Redirect, Route, Router as WouterRouter, Switch, useLocation, useParams } from 'wouter';
import { ClerkProvider as ClerkSdkProvider, SignIn as ClerkSignIn, SignUp as ClerkSignUp, useClerk as useClerkSdk, useUser as useUserSdk } from '@clerk/react';
import { shadcn } from '@clerk/themes';
import {
  ArrowLeft, ArrowUpRight, Award, Check, ChevronRight, CircleHelp, Clock3,
  Compass, Crosshair, FileVideo, Filter,
  Image as ImageIcon, MapPin, Menu, MessageCircle, MoreHorizontal, Navigation, Plus, Search, ShieldCheck,
  Sparkles, Target, Trophy, Upload, Users, Video, X, Zap,
} from 'lucide-react';
import {
  getGetPlaceQueryKey, getGetProfileQueryKey, getListGroupsQueryKey, getListPlaceGamesQueryKey,
  useAnalyzeSkillVideo, useCreateGame,
  useCreateGroup, useGetPlace, useGetProfile, useJoinGame, useJoinGroup, useListGroups,
  useListPlaceGames, useListPlaces, useListPlayers, useUpdateProfile,
  type Game, type GroupInput, type InterestGroup, type Place, type Player, type SkillAnalysis,
} from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useToast } from '@/hooks/use-toast';
import NotFound from '@/pages/not-found';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || '';
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const stripBase = (path: string) => basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
    socialButtonsPlacement: 'top' as const,
  },
  variables: {
    colorPrimary: '#ffde59',
    colorForeground: '#f7f5ef',
    colorMutedForeground: '#9d9aaf',
    colorDanger: '#ef6666',
    colorBackground: '#16162d',
    colorInput: '#20203b',
    colorInputForeground: '#f7f5ef',
    colorNeutral: '#403d5a',
    fontFamily: 'DM Sans, sans-serif',
    borderRadius: '0.9rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#16162d] rounded-3xl w-[440px] max-w-full overflow-hidden border border-[#403d5a]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#f7f5ef] font-bold',
    headerSubtitle: 'text-[#9d9aaf]',
    socialButtonsBlockButtonText: 'text-[#f7f5ef]',
    formFieldLabel: 'text-[#f7f5ef]',
    footerActionLink: 'text-[#ffde59]',
    footerActionText: 'text-[#9d9aaf]',
    dividerText: 'text-[#9d9aaf]',
    formButtonPrimary: 'bg-[#ffde59] text-[#16162d] hover:bg-[#ffe77e]',
    formFieldInput: 'bg-[#20203b] text-[#f7f5ef] border-[#403d5a]',
  },
};

const sports = ['All sports', 'Football', 'Cricket', 'Basketball', 'Tennis', 'Hockey', 'Kabaddi', 'Kho-Kho', 'Running', 'Climbing', 'Volleyball'];
const initials = (name = 'PlayLocal') => name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();

type AppAuthContextValue = {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: { id: string } | null;
  signOut: (options?: { redirectUrl?: string }) => Promise<void> | void;
};

const AppAuthContext = createContext<AppAuthContextValue | null>(null);

function useAppAuth() {
  const auth = useContext(AppAuthContext);
  if (!auth) throw new Error('PlayLocal authentication context is missing.');
  return auth;
}

function useUser() {
  const { isLoaded, isSignedIn, user } = useAppAuth();
  return { isLoaded, isSignedIn, user };
}

function useClerk() {
  const { signOut } = useAppAuth();
  return { signOut };
}

function Show({ when, children }: { when: 'signed-in' | 'signed-out'; children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAppAuth();
  if (!isLoaded) return null;
  const visible = when === 'signed-in' ? isSignedIn : !isSignedIn;
  return visible ? <>{children}</> : null;
}


function ActionButton({ children, onClick, type = 'button', variant = 'primary', disabled = false, className = '', testId = 'button-action' }: { children: ReactNode; onClick?: () => void; type?: 'button' | 'submit'; variant?: 'primary' | 'ghost' | 'outline'; disabled?: boolean; className?: string; testId?: string }) {
  const styles = variant === 'primary'
    ? 'bg-primary text-primary-foreground hover:brightness-105'
    : variant === 'outline'
      ? 'border border-border bg-transparent text-foreground hover:bg-white/5'
      : 'text-muted-foreground hover:text-foreground hover:bg-white/5';
  return <button type={type} onClick={onClick} disabled={disabled} data-testid={testId} className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}>{children}</button>;
}

function Avatar({ name, src, size = 'md', className = '' }: { name: string; src?: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizes = { sm: 'h-8 w-8 text-[10px]', md: 'h-10 w-10 text-xs', lg: 'h-24 w-24 text-2xl' };
  const imageSrc = src?.startsWith('data:image/') || src?.startsWith('http') ? src : undefined;
  return imageSrc
    ? <img src={imageSrc} alt={`${name} avatar`} data-testid={`img-avatar-${name.replace(/\s/g, '-').toLowerCase()}`} className={`${sizes[size]} rounded-full object-cover ring-2 ring-background ${className}`} />
    : <div aria-label={`${name} avatar`} data-testid={`img-avatar-${name.replace(/\s/g, '-').toLowerCase()}`} className={`${sizes[size]} flex shrink-0 items-center justify-center rounded-full bg-accent/20 font-display font-bold text-accent ring-2 ring-background ${className}`}>{initials(name)}</div>;
}

function QueryState({ loading, error, empty, children, retry }: { loading: boolean; error?: unknown; empty?: boolean; children: ReactNode; retry?: () => void }) {
  if (loading) return <div className="space-y-3" data-testid="state-loading">{[1, 2, 3].map((i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}</div>;
  if (error) return <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-center" data-testid="state-error"><CircleHelp className="mx-auto mb-2 text-destructive" /><p className="font-semibold">That did not load.</p><p className="mt-1 text-sm text-muted-foreground">Try again in a moment.</p>{retry && <ActionButton onClick={retry} variant="outline" className="mt-4">Retry</ActionButton>}</div>;
  if (empty) return <div className="rounded-2xl border border-dashed border-border bg-card/40 p-8 text-center" data-testid="state-empty"><Compass className="mx-auto mb-3 text-accent" /><p className="font-semibold">Nothing here yet</p><p className="mt-1 text-sm text-muted-foreground">Be the first to put something on the local radar.</p></div>;
  return <>{children}</>;
}

function AppShell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [mobileMenu, setMobileMenu] = useState(false);
  const { isSignedIn } = useUser();
  const { signOut } = useClerk();
  const { data: profile } = useGetProfile({ query: { enabled: Boolean(isSignedIn), queryKey: getGetProfileQueryKey() } });
  const nav = [
    { href: '/', label: 'Nearby', icon: Navigation },
    { href: '/groups', label: 'Groups', icon: Users },
    { href: '/players', label: 'Players', icon: Target },
  ];
  return <div className="app-noise min-h-[100dvh] bg-background text-foreground">
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar px-5 py-6 lg:flex">
      <Link href="/" data-testid="link-brand" className="mb-12 flex items-center gap-3 px-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Zap size={18} fill="currentColor" /></span>
        <span className="font-display text-xl font-bold tracking-tight">play<span className="text-primary">local</span></span>
      </Link>
      <div className="mb-4 px-2 font-mono-ui text-[10px] uppercase tracking-[.2em] text-muted-foreground">Find your people</div>
      <nav className="space-y-1">
        {nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} data-testid={`link-nav-${label.toLowerCase()}`} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${location === href ? 'bg-secondary text-secondary-foreground' : 'text-muted-foreground hover:bg-white/5 hover:text-foreground'}`}><Icon size={18} /><span>{label}</span>{location === href && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}</Link>)}
      </nav>
      <div className="mt-auto">
        <div className="mb-5 rounded-2xl border border-border bg-card p-4">
          <div className="mb-3 flex items-center gap-2"><Sparkles size={14} className="text-primary" /><span className="font-mono-ui text-[10px] uppercase tracking-wider text-primary">Local note</span></div>
          <p className="text-sm leading-relaxed text-muted-foreground">The best games usually start with “want to join?”</p>
        </div>
        <Show when="signed-in">
          <Link href="/profile" data-testid="link-profile-sidebar" className="flex items-center gap-3 rounded-xl p-2 hover:bg-white/5">
            <Avatar name={profile?.name || 'Your profile'} src={profile?.avatar} size="sm" />
            <div className="min-w-0"><div className="truncate text-sm font-semibold">{profile?.name || 'Your profile'}</div><div className="text-xs text-muted-foreground">{profile?.city || 'Set your city'}</div></div>
            <ChevronRight size={15} className="ml-auto text-muted-foreground" />
          </Link>
          <button onClick={() => signOut({ redirectUrl: basePath || '/' })} className="mt-2 w-full rounded-xl px-3 py-2 text-left text-xs text-muted-foreground hover:bg-white/5 hover:text-foreground">Sign out</button>
        </Show>
        <Show when="signed-out"><Link href="/sign-in" className="flex items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Sign in with Google</Link></Show>
      </div>
    </aside>
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border/70 bg-background/90 px-4 backdrop-blur lg:hidden">
      <Link href="/" data-testid="link-brand-mobile" className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Zap size={15} fill="currentColor" /></span><span className="font-display text-lg font-bold">play<span className="text-primary">local</span></span></Link>
      <div className="flex items-center gap-1"><Link href="/profile" data-testid="link-profile-mobile"><Avatar name={profile?.name || 'Profile'} src={profile?.avatar} size="sm" /></Link><ActionButton variant="ghost" onClick={() => setMobileMenu(!mobileMenu)} testId="button-mobile-menu"><Menu size={20} /></ActionButton></div>
      {mobileMenu && <nav className="absolute left-3 right-3 top-[60px] rounded-2xl border border-border bg-card p-2 shadow-2xl">{nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setMobileMenu(false)} data-testid={`link-mobile-${label.toLowerCase()}`} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold hover:bg-white/5"><Icon size={18} />{label}</Link>)}</nav>}
    </header>
    <main className="pb-20 lg:pl-64 lg:pb-0">{children}</main>
    <nav className="fixed bottom-0 left-0 right-0 z-30 flex h-[68px] items-center justify-around border-t border-border bg-sidebar/95 px-4 backdrop-blur lg:hidden">{nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} data-testid={`link-bottom-${label.toLowerCase()}`} className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${location === href ? 'text-primary' : 'text-muted-foreground'}`}><Icon size={19} />{label}</Link>)}<Link href="/profile" data-testid="link-bottom-profile" className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${location === '/profile' ? 'text-primary' : 'text-muted-foreground'}`}><Avatar name={profile?.name || 'Profile'} src={profile?.avatar} size="sm" className="h-5 w-5 text-[7px]" />Profile</Link></nav>
  </div>;
}

function HomePage() {
  const places = useListPlaces();
  const { toast } = useToast();
  const [selectedSport, setSelectedSport] = useState('All sports');
  const [search, setSearch] = useState('');
  const [selectedPlace, setSelectedPlace] = useState<string | null>(null);
  const list = useMemo(() => (places.data || []).filter((p) => (selectedSport === 'All sports' || p.sports.includes(selectedSport)) && `${p.name} ${p.address}`.toLowerCase().includes(search.toLowerCase())), [places.data, selectedSport, search]);
  return <div className="animate-enter">
    <section className="relative min-h-[440px] overflow-hidden border-b border-border lg:h-[calc(100dvh-1px)] lg:min-h-[700px]">
      <div className="map-surface absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_18%,rgba(255,222,93,.08),transparent_24%)]" />
        {list.slice(0, 8).map((place, index) => <Link href={`/places/${place.id}`} key={place.id} data-testid={`map-pin-${place.id}`} style={{ top: `${18 + index * 8}%` }} className={`absolute ${index % 2 ? 'right-[18%]' : 'left-[56%]'}`}><span onClick={() => setSelectedPlace(place.id)} className="pin-pulse flex h-9 w-9 items-center justify-center rounded-full border-2 border-primary bg-primary/20 text-primary shadow-lg shadow-primary/10"><MapPin size={16} fill="currentColor" /></span><span className={`mt-2 block whitespace-nowrap rounded-md bg-[#101028]/80 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur ${selectedPlace === place.id ? 'ring-1 ring-primary' : ''}`}>{place.name}</span></Link>)}
        <div className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-background via-background/70 to-transparent" />
      </div>
      <div className="relative z-10 mx-auto max-w-[1500px] px-5 pt-9 lg:px-14 lg:pt-14">
        <div className="max-w-xl"><div className="mb-4 flex items-center gap-2 font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary"><span className="h-1.5 w-1.5 rounded-full bg-primary" />Your local radar</div><h1 className="font-display text-4xl font-bold leading-[1.03] tracking-tight text-balance sm:text-6xl">Find a game.<br /><span className="text-accent">Find your people.</span></h1><p className="mt-5 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">The fastest way to move from new in town to “see you next week.”</p></div>
        <div className="mt-8 flex max-w-xl flex-col gap-2 sm:flex-row"><label className="flex flex-1 items-center gap-2 rounded-xl border border-border bg-card/90 px-3 backdrop-blur"><Search size={17} className="text-muted-foreground" /><input value={search} onChange={(e) => setSearch(e.target.value)} data-testid="input-search-places" placeholder="Search places nearby" className="w-full bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground" /></label><ActionButton onClick={() => toast({ title: 'You are exploring nearby', description: 'Showing the closest places on your radar.' })} variant="outline" className="justify-center" testId="button-around-me"><Crosshair size={16} />Around me</ActionButton></div>
      </div>
      <div className="absolute bottom-7 left-5 right-5 z-10 flex flex-wrap gap-2 lg:left-14"><span className="mr-1 flex items-center font-mono-ui text-[10px] uppercase tracking-wider text-muted-foreground">Sport</span>{sports.map((sport) => <button key={sport} onClick={() => setSelectedSport(sport)} data-testid={`filter-sport-${sport.toLowerCase().replace(/\s/g, '-')}`} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${selectedSport === sport ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card/75 text-muted-foreground hover:text-foreground'}`}>{sport}</button>)}</div>
    </section>
    <section className="mx-auto max-w-[1500px] px-5 py-9 lg:px-14 lg:py-12">
      <div className="mb-6 flex items-end justify-between"><div><div className="font-mono-ui text-[10px] uppercase tracking-[.2em] text-muted-foreground">Live nearby</div><h2 className="mt-2 font-display text-2xl font-bold">Places worth showing up for</h2></div><span className="font-mono-ui text-xs text-muted-foreground">{list.length} spots</span></div>
      <QueryState loading={places.isLoading} error={places.error} empty={!list.length} retry={() => places.refetch()}><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((place, i) => <PlaceCard key={place.id} place={place} delay={i} />)}</div></QueryState>
    </section>
  </div>;
}

function PlaceCard({ place, delay = 0 }: { place: Place; delay?: number }) {
  return <Link href={`/places/${place.id}`} data-testid={`card-place-${place.id}`} className={`group animate-enter-delay-${Math.min(delay + 1, 3)} animate-enter block overflow-hidden rounded-2xl border border-border bg-card transition hover:-translate-y-1 hover:border-accent/60`}>
    <div className="relative h-28 overflow-hidden bg-[#22204e]" style={{ background: `radial-gradient(circle at 70% 20%, ${place.accent || '#8f83ff'}55, transparent 40%), linear-gradient(130deg, #292452, #14152f)` }}><div className="absolute inset-0 opacity-30 [background-image:linear-gradient(35deg,transparent_45%,#b5a8ff_46%,transparent_47%),linear-gradient(150deg,transparent_60%,#7568da_61%,transparent_62%)]" /><span className="absolute right-3 top-3 rounded-full bg-background/75 px-2 py-1 font-mono-ui text-[10px] text-primary backdrop-blur">{place.distance}</span><MapPin className="absolute bottom-3 left-4 text-primary" size={20} /></div>
    <div className="p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-display font-bold">{place.name}</h3><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin size={12} />{place.address}</p></div><ArrowUpRight size={17} className="text-muted-foreground transition group-hover:text-primary" /></div><div className="mt-4 flex flex-wrap gap-1.5">{place.sports.map((sport) => <span key={sport} className="rounded-md bg-secondary px-2 py-1 text-[10px] font-semibold text-secondary-foreground">{sport}</span>)}</div></div>
  </Link>;
}

function PlacePage() {
  const params = useParams<{ placeId: string }>();
  const placeId = params.placeId || '';
  const place = useGetPlace(placeId, { query: { enabled: !!placeId, queryKey: getGetPlaceQueryKey(placeId) } });
  const games = useListPlaceGames(placeId, { query: { enabled: !!placeId, queryKey: getListPlaceGamesQueryKey(placeId) } });
  const [showHost, setShowHost] = useState(false);
  const join = useJoinGame();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { isSignedIn } = useUser();
  const [, setLocation] = useLocation();
  const handleJoin = (game: Game) => {
    if (!isSignedIn) {
      setLocation('/sign-in');
      return;
    }
    join.mutate({ gameId: game.id }, { onSuccess: () => { toast({ title: 'You are in.', description: `See you at ${game.placeName}.` }); qc.invalidateQueries({ queryKey: getListPlaceGamesQueryKey(placeId) }); qc.invalidateQueries({ queryKey: getGetPlaceQueryKey(placeId) }); }, onError: () => toast({ title: 'Could not join yet', description: 'Please try again.', variant: 'destructive' }) });
  };
  return <div className="mx-auto max-w-[1500px] px-5 py-6 lg:px-14 lg:py-10">
    <Link href="/" data-testid="link-back-nearby" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft size={16} />Back to nearby</Link>
    <QueryState loading={place.isLoading} error={place.error} retry={() => place.refetch()}><div className="grid gap-8 lg:grid-cols-[1.15fr_.85fr]">
      <div><div className="map-surface relative flex h-56 items-end overflow-hidden rounded-3xl border border-border p-6 sm:h-72"><div className="absolute left-[48%] top-[42%] pin-pulse rounded-full bg-primary p-3 text-primary-foreground"><MapPin size={22} fill="currentColor" /></div><div className="absolute inset-0 bg-gradient-to-t from-[#101028] via-transparent to-transparent" /><div className="relative"><div className="font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary">{place.data?.distance} away</div><h1 className="mt-2 font-display text-3xl font-bold">{place.data?.name}</h1><p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin size={14} />{place.data?.address}</p></div></div><div className="mt-5 flex flex-wrap gap-2">{place.data?.sports.map((sport) => <span key={sport} className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground">{sport}</span>)}</div><div className="mt-8 grid grid-cols-3 gap-2 rounded-2xl border border-border bg-card p-4"><div><div className="font-display text-xl font-bold">{games.data?.length || 0}</div><div className="text-xs text-muted-foreground">open games</div></div><div><div className="font-display text-xl font-bold">24/7</div><div className="text-xs text-muted-foreground">good energy</div></div><div><div className="font-display text-xl font-bold">near</div><div className="text-xs text-muted-foreground">your orbit</div></div></div></div>
      <div><div className="mb-4 flex items-end justify-between"><div><div className="font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary">Open invites</div><h2 className="mt-2 font-display text-2xl font-bold">Games happening here</h2></div><ActionButton onClick={() => isSignedIn ? setShowHost(true) : setLocation('/sign-in')} className="hidden sm:inline-flex" testId="button-host-game"><Plus size={16} />Host a game</ActionButton></div><div className="mb-4 sm:hidden"><ActionButton onClick={() => isSignedIn ? setShowHost(true) : setLocation('/sign-in')} className="w-full" testId="button-host-game-mobile"><Plus size={16} />Host a game</ActionButton></div><QueryState loading={games.isLoading} error={games.error} empty={!games.data?.length} retry={() => games.refetch()}><div className="space-y-3">{games.data?.map((game) => <GameCard key={game.id} game={game} onJoin={() => handleJoin(game)} joining={join.isPending} />)}</div></QueryState></div>
    </div></QueryState>
    {showHost && <HostGameModal place={place.data} onClose={() => setShowHost(false)} />}
  </div>;
}

function GameCard({ game, onJoin, joining }: { game: Game; onJoin: () => void; joining: boolean }) {
  return <div data-testid={`card-game-${game.id}`} className="rounded-2xl border border-border bg-card p-4 transition hover:border-accent/50"><div className="flex items-start justify-between gap-3"><div><div className="mb-2 flex items-center gap-2"><span className="rounded-md bg-primary/15 px-2 py-1 font-mono-ui text-[10px] font-bold uppercase tracking-wider text-primary">{game.sport}</span>{game.noFixedTime && <span className="text-[10px] text-muted-foreground">Flexible time</span>}</div><h3 className="font-display text-lg font-bold">{game.title}</h3><p className="mt-1 text-xs text-muted-foreground">Hosted by {game.host}</p></div><div className="rounded-xl bg-secondary px-2.5 py-2 text-center"><Users size={14} className="mx-auto mb-1 text-secondary-foreground" /><span className="font-mono-ui text-xs text-secondary-foreground">{game.players}/{game.playerLimit}</span></div></div><div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground"><span className="flex items-center gap-1"><Clock3 size={13} />{game.noFixedTime ? 'When it works' : `${game.date} · ${game.time}`}</span><span className="rounded-full border border-border px-2 py-1">{game.skillLevel}</span></div><ActionButton onClick={onJoin} disabled={game.joined || joining || game.players >= game.playerLimit} variant={game.joined ? 'outline' : 'primary'} className="mt-4 w-full" testId={`button-join-game-${game.id}`}>{game.joined ? <><Check size={15} />Joined</> : game.players >= game.playerLimit ? 'Full for now' : joining ? 'Joining…' : 'Join this game'}</ActionButton></div>;
}

function HostGameModal({ place, onClose }: { place?: Place; onClose: () => void }) {
  const create = useCreateGame();
  const { toast } = useToast();
  const qc = useQueryClient();
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const f = new FormData(event.currentTarget); const payload = { placeId: place?.id || null, placeName: place?.name || '', sport: String(f.get('sport')), title: String(f.get('title')), playerLimit: Number(f.get('playerLimit')), date: String(f.get('date')), time: String(f.get('time')), noFixedTime: f.get('noFixedTime') === 'on', skillLevel: String(f.get('skillLevel')) }; create.mutate({ data: payload }, { onSuccess: () => { toast({ title: 'Game posted', description: 'Your invite is now on the local radar.' }); if (place?.id) qc.invalidateQueries({ queryKey: getListPlaceGamesQueryKey(place.id) }); onClose(); }, onError: () => toast({ title: 'Could not post game', description: 'Check the details and try again.', variant: 'destructive' }) }); };
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"><div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-t-3xl border border-border bg-card p-5 shadow-2xl sm:rounded-3xl sm:p-7"><div className="mb-6 flex items-start justify-between"><div><div className="font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary">Put it out there</div><h2 className="mt-2 font-display text-2xl font-bold">Host a game</h2></div><ActionButton variant="ghost" onClick={onClose} testId="button-close-host-game"><X size={18} /></ActionButton></div><form onSubmit={submit} className="grid gap-4 sm:grid-cols-2"><label className="sm:col-span-2"><span className="field-label">Game title</span><input required name="title" data-testid="input-game-title" placeholder="Wednesday night run" className="field" /></label><label><span className="field-label">Sport</span><select name="sport" data-testid="select-game-sport" className="field">{(place?.sports || sports.slice(1)).map((s) => <option key={s}>{s}</option>)}</select></label><label><span className="field-label">Players needed</span><input required min="2" max="50" defaultValue="8" name="playerLimit" type="number" data-testid="input-game-limit" className="field" /></label><label><span className="field-label">Date</span><input name="date" required type="date" data-testid="input-game-date" className="field" /></label><label><span className="field-label">Time</span><input name="time" type="time" data-testid="input-game-time" className="field" /></label><label className="flex items-center gap-2 sm:col-span-2"><input name="noFixedTime" type="checkbox" data-testid="input-game-flexible" className="h-4 w-4 accent-primary" /><span className="text-sm text-muted-foreground">Keep timing flexible</span></label><label className="sm:col-span-2"><span className="field-label">Skill level</span><select name="skillLevel" data-testid="select-game-level" className="field"><option>Any level</option><option>Beginner friendly</option><option>Intermediate</option><option>Advanced</option></select></label><ActionButton type="submit" disabled={create.isPending} className="sm:col-span-2" testId="button-submit-game">{create.isPending ? 'Posting…' : 'Post game invite'}</ActionButton></form></div></div>;
}

function GroupsPage() {
  const groups = useListGroups();
  const join = useJoinGroup();
  const create = useCreateGroup();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [sport, setSport] = useState('All sports');
  const [showCreate, setShowCreate] = useState(false);
  const { isSignedIn } = useUser();
  const [, setLocation] = useLocation();
  const list = (groups.data || []).filter((group) => sport === 'All sports' || group.sport === sport);
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const f = new FormData(event.currentTarget); const data: GroupInput = { sport: String(f.get('sport')), name: String(f.get('name')), description: String(f.get('description')), memberLimit: Number(f.get('memberLimit')), location: String(f.get('location')), timing: String(f.get('timing')) }; create.mutate({ data }, { onSuccess: () => { toast({ title: 'Group created', description: 'Your people can find it now.' }); qc.invalidateQueries({ queryKey: getListGroupsQueryKey() }); setShowCreate(false); }, onError: () => toast({ title: 'Could not create group', variant: 'destructive' }) }); };
  const handleJoin = (group: InterestGroup) => {
    if (!isSignedIn) {
      setLocation('/sign-in');
      return;
    }
    join.mutate({ groupId: group.id }, { onSuccess: () => { toast({ title: `Welcome to ${group.name}` }); qc.invalidateQueries({ queryKey: getListGroupsQueryKey() }); }, onError: () => toast({ title: 'Could not join yet', variant: 'destructive' }) });
  };
  return <div className="mx-auto max-w-[1300px] px-5 py-8 lg:px-14 lg:py-12"><div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between"><div><div className="mb-3 flex items-center gap-2 font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary"><Users size={13} />Interest groups</div><h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">Find your kind<br /><span className="text-accent">of people.</span></h1><p className="mt-4 max-w-lg text-sm leading-relaxed text-muted-foreground">Sports that do not need a court booking. Small rituals, shared routes, familiar faces.</p></div><ActionButton onClick={() => setShowCreate(true)} testId="button-create-group"><Plus size={16} />Start a group</ActionButton></div><div className="mb-7 flex gap-2 overflow-auto pb-1">{sports.map((s) => <button key={s} onClick={() => setSport(s)} data-testid={`filter-group-${s.toLowerCase().replace(/\s/g, '-')}`} className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${sport === s ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground'}`}>{s}</button>)}</div><QueryState loading={groups.isLoading} error={groups.error} empty={!list.length} retry={() => groups.refetch()}><div className="grid gap-4 md:grid-cols-2">{list.map((group) => <div key={group.id} data-testid={`card-group-${group.id}`} className="rounded-2xl border border-border bg-card p-5 transition hover:border-accent/50"><div className="flex items-start justify-between"><span className="rounded-lg bg-accent/15 px-2.5 py-1.5 text-xs font-bold text-accent">{group.sport}</span><button onClick={() => toast({ title: group.name, description: `Hosted by ${group.host}.` })} data-testid={`button-more-group-${group.id}`} className="text-muted-foreground"><MoreHorizontal size={18} /></button></div><h2 className="mt-5 font-display text-xl font-bold">{group.name}</h2><p className="mt-2 min-h-10 text-sm leading-relaxed text-muted-foreground">{group.description}</p><div className="mt-5 space-y-2 text-xs text-muted-foreground"><span className="flex items-center gap-2"><MapPin size={14} className="text-accent" />{group.location || 'Local routes'}</span><span className="flex items-center gap-2"><Clock3 size={14} className="text-accent" />{group.timing || 'Timing shared in group'}</span></div><div className="mt-5 flex items-center justify-between border-t border-border pt-4"><span className="flex items-center gap-2 text-xs text-muted-foreground"><Avatar name={group.host} size="sm" /><span><strong className="text-foreground">{group.members}</strong> / {group.memberLimit} members</span></span><ActionButton onClick={() => handleJoin(group)} disabled={group.joined || join.isPending} variant={group.joined ? 'outline' : 'primary'} className="px-3 py-2" testId={`button-join-group-${group.id}`}>{group.joined ? <><Check size={14} />Joined</> : 'Join group'}</ActionButton></div></div>)}</div></QueryState>{showCreate && <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"><div className="w-full max-w-lg rounded-t-3xl border border-border bg-card p-6 sm:rounded-3xl"><div className="mb-6 flex justify-between"><div><div className="font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary">Make a little room</div><h2 className="mt-2 font-display text-2xl font-bold">Start a group</h2></div><ActionButton variant="ghost" onClick={() => setShowCreate(false)} testId="button-close-group"><X size={18} /></ActionButton></div><form onSubmit={submit} className="grid gap-4"><label><span className="field-label">Group name</span><input required name="name" data-testid="input-group-name" placeholder="Sunday sunrise runners" className="field" /></label><div className="grid gap-4 sm:grid-cols-2"><label><span className="field-label">Sport</span><select name="sport" data-testid="select-group-sport" className="field">{sports.slice(1).map((s) => <option key={s}>{s}</option>)}</select></label><label><span className="field-label">Member limit</span><input name="memberLimit" type="number" min="2" max="50" defaultValue="12" data-testid="input-group-limit" className="field" /></label></div><label><span className="field-label">What is the vibe?</span><textarea required name="description" data-testid="input-group-description" placeholder="A low-pressure place to..." className="field min-h-20 resize-none" /></label><div className="grid gap-4 sm:grid-cols-2"><label><span className="field-label">Where</span><input name="location" data-testid="input-group-location" placeholder="Mission District" className="field" /></label><label><span className="field-label">When</span><input name="timing" data-testid="input-group-timing" placeholder="Sundays, 8am" className="field" /></label></div><ActionButton type="submit" disabled={create.isPending} testId="button-submit-group">{create.isPending ? 'Creating…' : 'Create group'}</ActionButton></form></div></div>}</div>;
}

function PlayersPage() {
  const players = useListPlayers();
  const [search, setSearch] = useState('');
  const [sport, setSport] = useState('All sports');
  const [verified, setVerified] = useState(false);
  const list = (players.data || []).filter((p) => `${p.name} ${p.city} ${p.bio}`.toLowerCase().includes(search.toLowerCase()) && (sport === 'All sports' || p.sports.includes(sport)) && (!verified || p.verified));
  return <div className="mx-auto max-w-[1300px] px-5 py-8 lg:px-14 lg:py-12"><div className="mb-8"><div className="mb-3 flex items-center gap-2 font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary"><Target size={13} />Practice partners</div><h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">Meet people who<br /><span className="text-accent">take play seriously.</span></h1><p className="mt-4 max-w-lg text-sm leading-relaxed text-muted-foreground">For when you want to sharpen your game, not just fill a spot. Find a thoughtful match in your city.</p></div><div className="mb-7 flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:flex-row"><label className="flex flex-1 items-center gap-2 rounded-xl bg-muted px-3"><Search size={16} className="text-muted-foreground" /><input value={search} onChange={(e) => setSearch(e.target.value)} data-testid="input-search-players" placeholder="Search by name, city, or sport" className="w-full bg-transparent py-2.5 text-sm outline-none" /></label><select value={sport} onChange={(e) => setSport(e.target.value)} data-testid="select-player-sport" className="field sm:w-40">{sports.map((s) => <option key={s}>{s}</option>)}</select><button onClick={() => setVerified(!verified)} data-testid="button-filter-verified" className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold ${verified ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}><Filter size={14} />Verified only</button></div><QueryState loading={players.isLoading} error={players.error} empty={!list.length} retry={() => players.refetch()}><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{list.map((player) => <PlayerCard key={player.id} player={player} />)}</div></QueryState></div>;
}

function PlayerCard({ player }: { player: Player }) {
  const { toast } = useToast();
  return <div data-testid={`card-player-${player.id}`} className="group rounded-2xl border border-border bg-card p-5 transition hover:-translate-y-1 hover:border-accent/50"><div className="flex items-start justify-between"><div className="flex items-center gap-3"><Avatar name={player.name} src={player.avatar} size="md" /><div><h2 className="font-display font-bold">{player.name}</h2><p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin size={11} />{player.city}</p></div></div>{player.verified && <ShieldCheck size={19} className="text-primary" aria-label="Verified player" />}</div><div className="mt-5 flex flex-wrap gap-1.5">{player.sports.map((s) => <span key={s} className="rounded-md bg-secondary px-2 py-1 text-[10px] font-semibold text-secondary-foreground">{s}</span>)}<span className="rounded-md border border-border px-2 py-1 text-[10px] text-muted-foreground">{player.level}</span></div><p className="mt-4 text-sm leading-relaxed text-muted-foreground">{player.bio}</p>{player.achievements?.length > 0 && <div className="mt-4 flex items-center gap-2 text-xs text-primary"><Trophy size={14} />{player.achievements[0]}</div>}<div className="mt-5 flex items-center justify-between border-t border-border pt-4"><div className="text-xs"><span className="text-muted-foreground">Looking for </span><strong>{player.lookingFor}</strong></div><ActionButton onClick={() => toast({ title: `Connection request ready for ${player.name}`, description: 'Say hello when you are ready to make a plan.' })} variant="outline" className="px-3 py-2" testId={`button-message-player-${player.id}`}><MessageCircle size={14} />Connect</ActionButton></div></div>;
}

function ProfilePage() {
  const profile = useGetProfile();
  const update = useUpdateProfile();
  const analyze = useAnalyzeSkillVideo();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [avatar, setAvatar] = useState('');
  const [achievementImage, setAchievementImage] = useState('');
  const [analysis, setAnalysis] = useState<SkillAnalysis | null>(null);
  const [editing, setEditing] = useState(false);
  const current = profile.data;
  const { user } = useUser();
  useEffect(() => { if (current && !current.city) setEditing(true); }, [current]);
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const f = new FormData(event.currentTarget); const data = { name: String(f.get('name')), city: String(f.get('city')), bio: String(f.get('bio')), level: String(f.get('level')), lookingFor: String(f.get('lookingFor')), sports: String(f.get('sports')).split(',').map((s) => s.trim()).filter(Boolean), ...(avatar ? { avatar } : {}) }; update.mutate({ data }, { onSuccess: () => { toast({ title: 'Profile saved', description: 'Your local signal is looking good.' }); qc.invalidateQueries({ queryKey: getGetProfileQueryKey() }); setEditing(false); }, onError: () => toast({ title: 'Could not save profile', variant: 'destructive' }) }); };
  const handleAvatar = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => setAvatar(String(reader.result)); reader.readAsDataURL(file); };
  const handleAchievementImage = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 5 * 1024 * 1024) { toast({ title: 'That image is too large', description: 'Please choose an image under 5 MB.', variant: 'destructive' }); return; } const reader = new FileReader(); reader.onload = () => setAchievementImage(String(reader.result)); reader.readAsDataURL(file); };
  const handleVideo = (event: ChangeEvent<HTMLInputElement>) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 8 * 1024 * 1024) { toast({ title: 'That clip is too large', description: 'Please choose a video under 8 MB.', variant: 'destructive' }); return; } const reader = new FileReader(); reader.onload = () => analyze.mutate({ data: { filename: file.name, contentType: file.type, videoBase64: String(reader.result).split(',')[1] || '' } }, { onSuccess: (result) => { setAnalysis(result); toast({ title: 'Analysis ready', description: 'A second set of eyes for your next session.' }); update.mutate({ data: { videos: [...(current?.videos || []), `${file.name} · analyzed`] } }, { onSuccess: () => qc.invalidateQueries({ queryKey: getGetProfileQueryKey() }) }); }, onError: (error) => { const status = (error as { status?: number }).status; toast({ title: status === 503 ? 'AI key not set' : 'Analysis unavailable', description: status === 503 ? 'Add GEMINI_API_KEY to enable video analysis. Other PlayLocal features still work.' : 'Try a shorter video.', variant: 'destructive' }); } }); reader.readAsDataURL(file); };
  if (!current) return <div className="mx-auto max-w-4xl px-5 py-12"><QueryState loading={profile.isLoading} error={profile.error} retry={() => profile.refetch()}><div /></QueryState></div>;
  return <div className="mx-auto max-w-5xl px-5 py-8 lg:px-14 lg:py-12"><div className="mb-8 flex items-end justify-between"><div><div className="mb-3 flex items-center gap-2 font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary"><Compass size={13} />Your local signal</div><h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">Your profile.</h1></div><ActionButton onClick={() => setEditing(!editing)} variant={editing ? 'outline' : 'primary'} testId="button-edit-profile">{editing ? 'Cancel' : 'Edit profile'}</ActionButton></div><div className="grid gap-6 lg:grid-cols-[.8fr_1.2fr]"><section className="rounded-3xl border border-border bg-card p-6"><div className="flex items-center gap-4"><div className="relative"><Avatar name={current.name} src={avatar || current.avatar} size="lg" /><label htmlFor="avatar-upload" data-testid="button-upload-avatar" className="absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground"><Upload size={14} /><input id="avatar-upload" data-testid="input-upload-avatar" onChange={handleAvatar} type="file" accept="image/*" className="sr-only" /></label></div><div><h2 data-testid="text-profile-name" className="font-display text-2xl font-bold">{current.name}</h2><p data-testid="text-profile-city" className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin size={13} />{current.city}</p>{current.verified && <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary"><ShieldCheck size={13} />Verified player</span>}</div></div>{editing ? <form onSubmit={submit} className="mt-7 grid gap-4"><label><span className="field-label">Name</span><input required name="name" defaultValue={current.name} data-testid="input-profile-name" className="field" /></label><label><span className="field-label">City</span><input name="city" defaultValue={current.city} data-testid="input-profile-city" className="field" /></label><label><span className="field-label">Bio</span><textarea name="bio" defaultValue={current.bio} data-testid="input-profile-bio" className="field min-h-24 resize-none" /></label><label><span className="field-label">Sports, comma separated</span><input name="sports" defaultValue={current.sports.join(', ')} data-testid="input-profile-sports" className="field" /></label><div className="grid grid-cols-2 gap-3"><label><span className="field-label">Level</span><input name="level" defaultValue={current.level} data-testid="input-profile-level" className="field" /></label><label><span className="field-label">Looking for</span><input name="lookingFor" defaultValue={current.lookingFor} data-testid="input-profile-looking-for" className="field" /></label></div><ActionButton type="submit" disabled={update.isPending} testId="button-save-profile">{update.isPending ? 'Saving…' : 'Save changes'}</ActionButton></form> : <><p data-testid="text-profile-bio" className="mt-7 text-sm leading-relaxed text-muted-foreground">{current.bio}</p><div className="mt-5 flex flex-wrap gap-2">{current.sports.map((s) => <span key={s} className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground">{s}</span>)}<span className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">{current.level}</span></div></>}</section><div className="space-y-6"><section className="rounded-3xl border border-border bg-card p-6"><div className="flex items-start justify-between"><div><div className="mb-2 flex items-center gap-2 font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary"><Sparkles size={13} />AI skill analysis</div><h2 className="font-display text-xl font-bold">See what your game is saying.</h2><p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">Choose a clip from Proof videos below to get useful, human-readable feedback.</p></div><div className="rounded-xl bg-primary/10 p-3 text-primary"><Video size={20} /></div></div>{analysis && <AnalysisCard analysis={analysis} />}</section><section className="grid gap-6 sm:grid-cols-2"><div className="rounded-3xl border border-border bg-card p-6"><div className="mb-4 flex items-center justify-between gap-3"><div className="flex items-center gap-2 font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary"><Trophy size={13} />Achievements</div><label htmlFor="achievement-image" data-testid="button-upload-achievement-image" className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:border-primary/60 hover:text-foreground"><ImageIcon size={14} />Upload image<input id="achievement-image" data-testid="input-upload-achievement-image" onChange={handleAchievementImage} type="file" accept="image/*" className="sr-only" /></label></div>{achievementImage && <img src={achievementImage} alt="Achievement preview" data-testid="img-achievement-preview" className="mb-4 h-32 w-full rounded-2xl object-cover ring-1 ring-border" />}{current.achievements?.length ? <div className="space-y-3">{current.achievements.map((a) => <div key={a} className="flex items-start gap-3 text-sm"><Award size={16} className="mt-0.5 shrink-0 text-primary" />{a}</div>)}</div> : <p className="text-sm text-muted-foreground">{achievementImage ? 'Achievement image ready to add.' : 'Your next one belongs here.'}</p>}</div><div className="rounded-3xl border border-border bg-card p-6"><div className="mb-4 flex items-center justify-between gap-3"><div className="flex items-center gap-2 font-mono-ui text-[10px] uppercase tracking-[.2em] text-primary"><Video size={13} />Proof videos</div><label htmlFor="skill-video" data-testid="button-upload-video" className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-accent/60 bg-accent/5 px-3 py-2 text-xs font-semibold text-accent transition hover:bg-accent/10"><FileVideo size={14} />{analyze.isPending ? 'Reviewing…' : 'Upload video'}<input id="skill-video" data-testid="input-upload-video" onChange={handleVideo} type="file" accept="video/mp4,video/quicktime,video/*" className="sr-only" /></label></div>{current.videos?.length ? <div className="space-y-3">{current.videos.map((video) => <div key={video} className="flex items-center gap-2 text-sm"><PlayIcon /><span className="truncate">{video}</span></div>)}</div> : <p className="text-sm text-muted-foreground">Show a little of how you play.</p>}</div></section></div></div></div>;
}

function PlayIcon() { return <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent"><ArrowUpRight size={13} /></span>; }
function AnalysisCard({ analysis }: { analysis: SkillAnalysis }) { return <div data-testid="card-skill-analysis" className="mt-6 rounded-2xl border border-primary/20 bg-primary/5 p-5"><div className="flex items-center justify-between"><span className="font-mono-ui text-[10px] uppercase tracking-wider text-primary">Your read</span><span className="rounded-full bg-primary/15 px-2 py-1 text-[10px] font-bold text-primary">{analysis.confidence} confidence</span></div><p className="mt-3 text-sm leading-relaxed">{analysis.summary}</p><div className="mt-4 grid gap-4 sm:grid-cols-2"><div><div className="mb-2 text-xs font-bold text-primary">Strengths</div>{analysis.strengths.map((s) => <div key={s} className="mb-1 flex gap-2 text-xs text-muted-foreground"><Check size={13} className="shrink-0 text-primary" />{s}</div>)}</div><div><div className="mb-2 text-xs font-bold text-accent">Focus next</div>{analysis.focus.map((s) => <div key={s} className="mb-1 flex gap-2 text-xs text-muted-foreground"><Target size={13} className="shrink-0 text-accent" />{s}</div>)}</div></div></div>; }

function DemoAuthPage() {
  const [, setLocation] = useLocation();
  return <div className="app-noise flex min-h-[100dvh] items-center justify-center bg-background px-4"><div className="w-full max-w-md rounded-3xl border border-border bg-card p-8 text-center"><div className="mb-3 font-display text-2xl font-bold">PlayLocal demo mode</div><p className="mb-6 text-sm leading-relaxed text-muted-foreground">This review build uses a shared demo player so the main experience can be tested without external authentication keys.</p><ActionButton onClick={() => setLocation('/')} className="w-full">Continue to PlayLocal</ActionButton></div></div>;
}
function SignInPage() { return clerkPubKey ? <div className="app-noise flex min-h-[100dvh] items-center justify-center bg-background px-4"><ClerkSignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></div> : <DemoAuthPage />; }
function SignUpPage() { return clerkPubKey ? <div className="app-noise flex min-h-[100dvh] items-center justify-center bg-background px-4"><ClerkSignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /></div> : <DemoAuthPage />; }
function ProtectedProfilePage() { const { isLoaded, isSignedIn } = useUser(); if (!isLoaded) return null; return isSignedIn ? <ProfilePage /> : <Redirect to="/sign-in" />; }
function MainRouter() { return <AppShell><ErrorBoundary><Switch><Route path="/" component={HomePage} /><Route path="/places/:placeId" component={PlacePage} /><Route path="/groups" component={GroupsPage} /><Route path="/players" component={PlayersPage} /><Route path="/profile" component={ProtectedProfilePage} /><Route component={NotFound} /></Switch></ErrorBoundary></AppShell>; }
function Router() { return <Switch><Route path="/sign-in/*?" component={SignInPage} /><Route path="/sign-up/*?" component={SignUpPage} /><Route component={MainRouter} /></Switch>; }
function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerkSdk();
  const previousUserId = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const userId = user?.id ?? null;
    if (previousUserId.current !== undefined && previousUserId.current !== userId) queryClient.clear();
    previousUserId.current = userId;
  }), [addListener]);
  return null;
}
function ClerkAppContent() {
  const clerkUser = useUserSdk();
  const clerk = useClerkSdk();
  const authValue = useMemo<AppAuthContextValue>(() => ({
    isLoaded: clerkUser.isLoaded,
    isSignedIn: Boolean(clerkUser.isSignedIn),
    user: clerkUser.user ? { id: clerkUser.user.id } : null,
    signOut: (options) => clerk.signOut(options),
  }), [clerkUser.isLoaded, clerkUser.isSignedIn, clerkUser.user, clerk.signOut]);

  return <AppAuthContext.Provider value={authValue}><QueryClientProvider client={queryClient}><ClerkQueryClientCacheInvalidator /><TooltipProvider><Router /><Toaster /></TooltipProvider></QueryClientProvider></AppAuthContext.Provider>;
}

function DemoAppWithRoutes() {
  const authValue = useMemo<AppAuthContextValue>(() => ({
    isLoaded: true,
    isSignedIn: true,
    user: { id: 'me' },
    signOut: () => undefined,
  }), []);

  return <AppAuthContext.Provider value={authValue}><QueryClientProvider client={queryClient}><TooltipProvider><Router /><Toaster /></TooltipProvider></QueryClientProvider></AppAuthContext.Provider>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  return <ClerkSdkProvider publishableKey={clerkPubKey} proxyUrl={clerkProxyUrl} appearance={clerkAppearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} localization={{ signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to find games and people nearby' } }, signUp: { start: { title: 'Join PlayLocal', subtitle: 'Create your local player profile' } } }} routerPush={(to) => setLocation(stripBase(to))} routerReplace={(to) => setLocation(stripBase(to), { replace: true })}><ClerkAppContent /></ClerkSdkProvider>;
}

function App() { return <WouterRouter base={basePath}>{clerkPubKey ? <ClerkProviderWithRoutes /> : <DemoAppWithRoutes />}</WouterRouter>; }
export default App;