import { apiFetch } from "./service/apiFetch";

import React, { useEffect, useRef, useState } from 'react';
import {
    BrowserRouter,
    Routes,
    Route,
    Link,
    Navigate,
    Outlet,
    useLocation
} from 'react-router-dom';

import './App.css';

import Home from './Components/Home';
import About from './Components/About';
import Contact from './Components/Contact';
import DailyNoteForm from './Components/DailyNoteForm';
import CreateWorkspace from './Components/CreateWorkspace';
import GetAllNote from './Components/GetAllNote';
import PageNotFound from './Components/PageNotFound';
import GetAllShortNotes from './Components/GetAllShortNotes';
import CreateShortNote from './Components/CreateShortNote';
import AllWorkspace from './Components/AllWorkspace';
import TodayTask from './Components/TodayTask';
import TaskComponent from './Components/TaskComponent';
import GetAllTask from './Components/GetAllTask';
import CameraUploadComponent from './Components/CameraUploadComponent';
import VideoRecorderComponent from './Components/VideoRecorderComponent';
import LiveStreamComponent from './Components/LiveStreamComponent';
import ShortNoteView from './Components/ShortNoteView';
import ShortNoteUpdate from './Components/ShortNoteUpdate';
import { VideoListModal } from './Components/VideoListModal';
import MountainVideoStudioUI from './Components/MountainVideoStudioUI';
import NoteChat from './Components/NoteChat';

import Login from './Components/Login';
import Register from './Components/Register';

function ProtectedRoute() {
    const token = localStorage.getItem('accessToken');
    const location = useLocation();

    if (!token) {
        return (
            <Navigate
                to="/login"
                state={{ from: location }}
                replace
            />
        );
    }

    return <Outlet />;
}

function AppLayout() {
    const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);

    const profileRef = useRef<HTMLDivElement>(null);

    const location = useLocation();

    const token = localStorage.getItem('accessToken');
    const userId = localStorage.getItem('userId') || '';

    const userName = localStorage.getItem('fullName') || 'My Account';
    const userEmail = localStorage.getItem('userEmail') || '';

    const initials = userName
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map(name => name.charAt(0))
        .slice(0, 2)
        .join('')
        .toUpperCase();

    const isAuthPage =
        location.pathname === '/login' ||
        location.pathname === '/register';

    const closeAll = () => {
        setActiveDropdown(null);
        setMobileMenuOpen(false);
        setProfileOpen(false);
    };

    useEffect(() => {
        const handleOutsideClick = (event: MouseEvent) => {
            if (
                profileRef.current &&
                !profileRef.current.contains(event.target as Node)
            ) {
                setProfileOpen(false);
            }
        };

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setProfileOpen(false);
                setActiveDropdown(null);
                setMobileMenuOpen(false);
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleEscape);

        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleEscape);
        };
    }, []);

    const handleLogout = async () => {
        const token = localStorage.getItem('accessToken');

        if (!token) {
            closeAll();
            window.location.replace('/login');
            return;
        }

        try {
            const AUTH_API_URL = import.meta.env.VITE_AUTH_SERVICE || "http://localhost:3000";
            const response = await apiFetch(`${AUTH_API_URL}/logout`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(`Logout failed: ${response.status}`);
            }

            localStorage.removeItem('accessToken');
            localStorage.removeItem('userId');
            localStorage.removeItem('userName');
            localStorage.removeItem('userEmail');
            closeAll();
            window.location.replace('/login');

        } catch (error) {
            console.error('Logout API failed:', error);
        }
    };

    return (
        <>
            {!isAuthPage && (
                <header
                    style={tcsNavStyles.header}
                    onMouseLeave={() => setActiveDropdown(null)}
                >
                    <div style={tcsNavStyles.topBar}>

                        <Link
                            to="/"
                            style={tcsNavStyles.logoArea}
                            onClick={closeAll}
                        >
                            <span style={tcsNavStyles.logoIcon}>🏢</span>

                            <div style={tcsNavStyles.logoTextGroup}>
                                <span style={tcsNavStyles.logoTitle}>
                                    DAILYNOTES
                                </span>

                                <span style={tcsNavStyles.logoSubtitle}>
                                    STUDIO ENTERPRISE
                                </span>
                            </div>
                        </Link>

                        <nav
                            className={
                                mobileMenuOpen
                                    ? 'tcs-main-nav-mobile'
                                    : 'tcs-main-nav-desktop'
                            }
                            style={tcsNavStyles.mainNav}
                        >

                            {/* NOTES MENU */}
                            <div
                                style={tcsNavStyles.navItem}
                                onMouseEnter={() => setActiveDropdown('notes')}
                                onClick={() =>
                                    setActiveDropdown(
                                        activeDropdown === 'notes' ? null : 'notes'
                                    )
                                }
                            >
                                <span style={tcsNavStyles.navLinkText}>
                                    Notes & Vault{' '}
                                    <span style={tcsNavStyles.caret}>▾</span>
                                </span>
                            </div>

                            {/* WORKSPACE MENU */}
                            <div
                                style={tcsNavStyles.navItem}
                                onMouseEnter={() => setActiveDropdown('workspace')}
                                onClick={() =>
                                    setActiveDropdown(
                                        activeDropdown === 'workspace'
                                            ? null
                                            : 'workspace'
                                    )
                                }
                            >
                                <span style={tcsNavStyles.navLinkText}>
                                    Workspaces & Tasks{' '}
                                    <span style={tcsNavStyles.caret}>▾</span>
                                </span>
                            </div>

                            {/* MEDIA MENU */}
                            <div
                                style={tcsNavStyles.navItem}
                                onMouseEnter={() => setActiveDropdown('media')}
                                onClick={() =>
                                    setActiveDropdown(
                                        activeDropdown === 'media' ? null : 'media'
                                    )
                                }
                            >
                                <span style={tcsNavStyles.navLinkText}>
                                    Media & Studios{' '}
                                    <span style={tcsNavStyles.caret}>▾</span>
                                </span>
                            </div>

                            {/* ABOUT */}
                            {localStorage.getItem("refreshToken") === null && (
                                <div style={tcsNavStyles.navItem}>
                                    <Link
                                        to="/about"
                                        style={{
                                            ...tcsNavStyles.navLinkText,
                                            textDecoration: 'none',
                                            color: '#f4f4f5'
                                        }}
                                        onClick={closeAll}
                                    >
                                        About
                                    </Link>
                                </div>
                            )}

                            {/* CONTACT */}
                            {localStorage.getItem("refreshToken") === null && (
                                <div style={tcsNavStyles.navItem}>
                                    <Link
                                        to="/contact"
                                        style={{
                                            ...tcsNavStyles.navLinkText,
                                            textDecoration: 'none',
                                            color: '#f4f4f5'
                                        }}
                                        onClick={closeAll}
                                    >
                                        Contact
                                    </Link>
                                </div>
                            )}

                            {/* PROFILE DROPDOWN */}
                            <div
                                ref={profileRef}
                                style={tcsNavStyles.profileContainer}
                            >
                                <button
                                    type="button"
                                    style={tcsNavStyles.profileTrigger}
                                    onClick={() => {
                                        setActiveDropdown(null);
                                        setProfileOpen(!profileOpen);
                                    }}
                                    aria-expanded={profileOpen}
                                    aria-haspopup="true"
                                >
                                    <span style={tcsNavStyles.avatar}>
                                        {initials || 'U'}
                                    </span>

                                    <span style={tcsNavStyles.profileName}>
                                        {userName}
                                    </span>

                                    <span style={tcsNavStyles.profileCaret}>
                                        {profileOpen ? '▴' : '▾'}
                                    </span>
                                </button>

                                {profileOpen && (
                                    <div
                                        style={tcsNavStyles.profileDropdown}
                                        role="menu"
                                    >
                                        <div style={tcsNavStyles.profileInfo}>
                                            <div style={tcsNavStyles.profileAvatarLarge}>
                                                {initials || 'U'}
                                            </div>

                                            <div style={tcsNavStyles.profileDetails}>
                                                <strong>{userName}</strong>

                                                {userEmail && (
                                                    <span style={tcsNavStyles.profileEmail}>
                                                        {userEmail}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div style={tcsNavStyles.profileDivider} />

                                        <button
                                            type="button"
                                            style={tcsNavStyles.profileMenuItem}
                                            onClick={() => setProfileOpen(false)}
                                            role="menuitem"
                                        >
                                            <span>👤</span>
                                            <span>My Profile</span>
                                        </button>

                                        <button
                                            type="button"
                                            style={tcsNavStyles.profileMenuItem}
                                            onClick={() => setProfileOpen(false)}
                                            role="menuitem"
                                        >
                                            <span>⚙️</span>
                                            <span>Settings</span>
                                        </button>

                                        <div style={tcsNavStyles.profileDivider} />

                                        <button
                                            type="button"
                                            style={tcsNavStyles.signOutButton}
                                            onClick={handleLogout}
                                            role="menuitem"
                                        >
                                            <span>↪</span>
                                            <span>Sign out</span>
                                        </button>
                                    </div>
                                )}
                            </div>

                        </nav>
                    </div>

                    {/* MEGA MENUS */}
                    {activeDropdown && (
                        <div
                            style={tcsNavStyles.megaMenu}
                            onMouseLeave={() => setActiveDropdown(null)}
                        >
                            <div style={tcsNavStyles.megaMenuContent}>

                                {activeDropdown === 'notes' && (
                                    <div style={tcsNavStyles.menuGrid}>
                                        <div style={tcsNavStyles.menuColumn}>
                                            <h4 style={tcsNavStyles.columnHeading}>
                                                Core Notes
                                            </h4>

                                            <Link to="/" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                Home Dashboard
                                            </Link>

                                            <Link to="/create-note" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                Create New Note
                                            </Link>

                                            <Link to="/all-note" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                View All Notes
                                            </Link>

                                            <Link to="/chat" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                Real-time Chat
                                            </Link>
                                        </div>

                                        <div style={tcsNavStyles.menuColumn}>
                                            <h4 style={tcsNavStyles.columnHeading}>
                                                Short Notes
                                            </h4>

                                            <Link to="/short-note" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                Create Short Note
                                            </Link>

                                            <Link to="/get-all-short-notes" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                Short Notes Archive
                                            </Link>
                                        </div>
                                    </div>
                                )}

                                {activeDropdown === 'workspace' && (
                                    <div style={tcsNavStyles.menuGrid}>
                                        <div style={tcsNavStyles.menuColumn}>
                                            <h4 style={tcsNavStyles.columnHeading}>
                                                Workspaces
                                            </h4>

                                            <Link to="/workspace" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                Create Workspace
                                            </Link>

                                            <Link to="/all-workspace" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                All Workspaces
                                            </Link>
                                        </div>

                                        <div style={tcsNavStyles.menuColumn}>
                                            <h4 style={tcsNavStyles.columnHeading}>
                                                Task Management
                                            </h4>

                                            <Link to="/task" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                Task Configuration
                                            </Link>

                                            <Link to="/today-task" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                Today's Tasks
                                            </Link>

                                            <Link to="/get-all-tasks" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                All Assigned Tasks
                                            </Link>
                                        </div>
                                    </div>
                                )}

                                {activeDropdown === 'media' && (
                                    <div style={tcsNavStyles.menuGrid}>
                                        <div style={tcsNavStyles.menuColumn}>
                                            <h4 style={tcsNavStyles.columnHeading}>
                                                Capture & Stream Studios
                                            </h4>

                                            <Link to="/camera-upload" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                📸 Capture & Attach
                                            </Link>

                                            <Link to="/video-recorder" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                🎥 Mountain Video Recorder
                                            </Link>

                                            <Link to="/video-library" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                📂 Video Library & Playback
                                            </Link>

                                            <Link to="/live-stream" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                📡 Live Broadcaster Studio
                                            </Link>

                                            <Link to="/adventure-studio" style={tcsNavStyles.subLink} onClick={closeAll}>
                                                🏔️ Adventure Studio
                                            </Link>
                                        </div>
                                    </div>
                                )}

                            </div>
                        </div>
                    )}
                </header>
            )}

            <main
                style={{
                    padding: isAuthPage ? '0' : '24px',
                    maxWidth: isAuthPage ? 'none' : '1200px',
                    margin: '0 auto'
                }}
            >
                <Routes>
                    <Route
                        path="/login"
                        element={
                            token
                                ? <Navigate to="/" replace />
                                : <Login />
                        }
                    />

                    <Route
                        path="/register"
                        element={
                            token
                                ? <Navigate to="/" replace />
                                : <Register />
                        }
                    />

                    <Route element={<ProtectedRoute />}>
                        <Route path="/" element={<Home />} />
                        <Route path="/workspace" element={<CreateWorkspace />} />
                        <Route path="/about" element={<About />} />
                        <Route path="/contact" element={<Contact />} />
                        <Route path="/all-note" element={<GetAllNote />} />
                        <Route path="/create-note" element={<DailyNoteForm />} />
                        <Route path="/short-note" element={<CreateShortNote />} />
                        <Route path="/short-note/:id" element={<ShortNoteView />} />
                        <Route path="/short-note/:id/update" element={<ShortNoteUpdate />} />
                        <Route path="/camera-upload" element={<CameraUploadComponent />} />
                        <Route path="/get-all-short-notes" element={<GetAllShortNotes />} />
                        <Route path="/all-workspace" element={<AllWorkspace />} />
                        <Route path="/task" element={<TaskComponent />} />
                        <Route path="/today-task" element={<TodayTask />} />
                        <Route path="/get-all-tasks" element={<GetAllTask />} />
                        <Route path="/video-recorder" element={<VideoRecorderComponent />} />

                        <Route
                            path="/video-library"
                            element={<VideoListModal userId={userId} />}
                        />

                        <Route path="/live-stream" element={<LiveStreamComponent />} />
                        <Route path="/adventure-studio" element={<MountainVideoStudioUI />} />
                        <Route path="/chat" element={<NoteChat />} />
                    </Route>

                    <Route path="*" element={<PageNotFound />} />
                </Routes>
            </main>
        </>
    );
}

function App() {
    return (
        <BrowserRouter>
            <AppLayout />
        </BrowserRouter>
    );
}

const tcsNavStyles: Record<string, React.CSSProperties> = {

    header: {
        backgroundColor: '#121214',
        color: '#ffffff',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
        borderBottom: '1px solid #27272a',
        position: 'sticky',
        top: 0,
        zIndex: 1000
    },

    topBar: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '16px 32px',
        maxWidth: '1400px',
        margin: '0 auto',
        position: 'relative'
    },

    logoArea: {
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        textDecoration: 'none',
        color: '#ffffff'
    },

    logoIcon: {
        fontSize: '24px'
    },

    logoTextGroup: {
        display: 'flex',
        flexDirection: 'column'
    },

    logoTitle: {
        fontWeight: 800,
        fontSize: '15px',
        letterSpacing: '1px',
        color: '#ffffff'
    },

    logoSubtitle: {
        fontSize: '9px',
        fontWeight: 600,
        color: '#71717a',
        letterSpacing: '1.5px'
    },

    mobileToggleBtn: {
        background: 'none',
        border: 'none',
        color: '#ffffff',
        fontSize: '26px',
        cursor: 'pointer'
    },

    mainNav: {
        display: 'flex',
        alignItems: 'center',
        gap: '32px'
    },

    navItem: {
        cursor: 'pointer',
        padding: '8px 0',
        position: 'relative'
    },

    navLinkText: {
        fontSize: '14px',
        fontWeight: 600,
        color: '#e4e4e7',
        display: 'flex',
        alignItems: 'center',
        gap: '4px'
    },

    caret: {
        fontSize: '11px',
        color: '#a1a1aa'
    },

    /* PROFILE DROPDOWN */

    profileContainer: {
        position: 'relative',
        marginLeft: '4px'
    },

    profileTrigger: {
        display: 'flex',
        alignItems: 'center',
        gap: '9px',
        background: '#202024',
        border: '1px solid #35353b',
        borderRadius: '8px',
        padding: '6px 10px',
        color: '#f4f4f5',
        cursor: 'pointer',
        fontFamily: 'inherit'
    },

    avatar: {
        width: '30px',
        height: '30px',
        minWidth: '30px',
        borderRadius: '50%',
        background: '#2563eb',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '11px',
        fontWeight: 700
    },

    profileName: {
        fontSize: '13px',
        fontWeight: 600,
        maxWidth: '125px',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap'
    },

    profileCaret: {
        fontSize: '11px',
        color: '#a1a1aa'
    },

    profileDropdown: {
        position: 'absolute',
        top: 'calc(100% + 10px)',
        right: 0,
        width: '225px',
        padding: '8px',
        background: '#202024',
        border: '1px solid #38383f',
        borderRadius: '10px',
        boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
        zIndex: 1100
    },

    profileInfo: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px'
    },

    profileAvatarLarge: {
        width: '36px',
        height: '36px',
        minWidth: '36px',
        borderRadius: '50%',
        background: '#2563eb',
        color: '#ffffff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '12px',
        fontWeight: 700
    },

    profileDetails: {
        display: 'flex',
        flexDirection: 'column',
        gap: '4px',
        minWidth: 0,
        color: '#ffffff',
        fontSize: '13px'
    },

    profileEmail: {
        color: '#a1a1aa',
        fontSize: '11px',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap'
    },

    profileDivider: {
        height: '1px',
        background: '#38383f',
        margin: '5px 0'
    },

    profileMenuItem: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        width: '100%',
        padding: '10px',
        background: 'transparent',
        border: 'none',
        borderRadius: '6px',
        color: '#e4e4e7',
        fontSize: '13px',
        textAlign: 'left',
        cursor: 'pointer'
    },

    signOutButton: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        width: '100%',
        padding: '10px',
        background: 'transparent',
        border: 'none',
        borderRadius: '6px',
        color: '#f87171',
        fontSize: '13px',
        fontWeight: 600,
        textAlign: 'left',
        cursor: 'pointer'
    },

    /* MEGA MENU */

    megaMenu: {
        position: 'absolute',
        top: '100%',
        left: 0,
        width: '100vw',
        backgroundColor: '#18181b',
        borderBottom: '1px solid #27272a',
        boxShadow: '0 20px 40px rgba(0,0,0,0.6)'
    },

    megaMenuContent: {
        maxWidth: '1200px',
        margin: '0 auto',
        padding: '32px 24px'
    },

    menuGrid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '32px'
    },

    menuColumn: {
        display: 'flex',
        flexDirection: 'column',
        gap: '12px'
    },

    columnHeading: {
        fontSize: '12px',
        fontWeight: 700,
        textTransform: 'uppercase',
        color: '#38bdf8',
        letterSpacing: '1px',
        marginBottom: '4px'
    },

    subLink: {
        fontSize: '13px',
        fontWeight: 500,
        color: '#d4d4d8',
        textDecoration: 'none',
        padding: '4px 0'
    }
};

export default App;
