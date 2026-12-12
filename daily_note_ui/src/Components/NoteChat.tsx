
import React, { useEffect, useMemo, useRef, useState } from 'react';
import './CSS/NoteChat.css';

type Message = {
  id: number;
  author: string;
  initials: string;
  time: string;
  text: string;
  mine?: boolean;
  reactions?: string[];
};

type Chat = {
  id: number;
  title: string;
  subtitle: string;
  initials: string;
  color: string;
  preview: string;
  time: string;
  unread?: number;
  online?: boolean;
};

const chats: Chat[] = [
  { id: 1, title: 'Project Phoenix', subtitle: 'Note conversation', initials: 'PP', color: 'violet', preview: 'I have pushed the latest changes.', time: '10:42 AM', unread: 2, online: true },
  { id: 2, title: 'Sprint Planning', subtitle: 'Team conversation', initials: 'SP', color: 'blue', preview: 'Let’s review the open tasks.', time: 'Yesterday' },
  { id: 3, title: 'API Integration', subtitle: 'Note conversation', initials: 'AI', color: 'green', preview: 'The endpoint is ready for testing.', time: 'Tue' },
  { id: 4, title: 'Design Review', subtitle: 'Team conversation', initials: 'DR', color: 'orange', preview: 'Added comments to the mockups.', time: 'Mon' },
];

const initialMessages: Record<number, Message[]> = {
  1: [
    { id: 1, author: 'Priya Sharma', initials: 'PS', time: '10:18 AM', text: 'Good morning team! I have updated the project notes with the latest requirements.' },
    { id: 2, author: 'Rahul Verma', initials: 'RV', time: '10:24 AM', text: 'Thanks, Priya. I’ll review the API changes and share feedback shortly.' },
    { id: 3, author: 'You', initials: 'AS', time: '10:31 AM', text: 'I have completed the WebSocket connection flow. Next I’m working on message delivery and reconnect handling.', mine: true, reactions: ['👍 2'] },
    { id: 4, author: 'Priya Sharma', initials: 'PS', time: '10:42 AM', text: 'Great progress! Let’s make sure failed messages show a clear retry option.' },
  ],
  2: [],
  3: [],
  4: [],
};

export default function NoteChat() {
  const [activeChat, setActiveChat] = useState(1);
  const [messagesByChat, setMessagesByChat] = useState(initialMessages);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [search, setSearch] = useState('');
  const [showInfo, setShowInfo] = useState(true);
  const [showSidebar, setShowSidebar] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'files'>('chat');

  const messageEndRef = useRef<HTMLDivElement>(null);

  const currentChat = chats.find(chat => chat.id === activeChat) ?? chats[0];
  const messages = messagesByChat[activeChat] ?? [];
  const draft = drafts[activeChat] ?? '';

  const filteredChats = useMemo(
    () => chats.filter(chat =>
      chat.title.toLowerCase().includes(search.toLowerCase())
    ),
    [search]
  );

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, activeChat, activeTab]);

  const selectChat = (chatId: number) => {
    setActiveChat(chatId);
    setActiveTab('chat');
    setShowSidebar(false);
  };

  const updateDraft = (value: string) => {
    setDrafts(previous => ({
      ...previous,
      [activeChat]: value,
    }));
  };

  const sendMessage = () => {
    const value = draft.trim();

    if (!value) return;

    const newMessage: Message = {
      id: Date.now(),
      author: 'You',
      initials: 'AS',
      time: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      text: value,
      mine: true,
    };

    setMessagesByChat(previous => ({
      ...previous,
      [activeChat]: [...(previous[activeChat] ?? []), newMessage],
    }));

    setDrafts(previous => ({
      ...previous,
      [activeChat]: '',
    }));
  };

  return (
    <div className="dn-chat-shell">

      {showSidebar && (
        <button
          className="dn-sidebar-backdrop"
          onClick={() => setShowSidebar(false)}
          aria-label="Close chat navigation"
        />
      )}

      {/* Sidebar */}
      <aside className={`dn-sidebar ${showSidebar ? 'mobile-open' : ''}`}>

        <div className="dn-brand">
          <div className="dn-brand-mark">D</div>
          <span>Daily Note</span>
          <button className="dn-icon-btn" aria-label="More options">
            ···
          </button>
        </div>

        <div className="dn-workspace">
          <span className="dn-workspace-avatar">A</span>
          <div>
            <strong>My workspace</strong>
            <small>Personal workspace</small>
          </div>
          <span className="dn-chevron">⌄</span>
        </div>

        <div className="dn-nav-label">WORKSPACE</div>

        <button className="dn-nav-item">
          <span>▤</span> My Notes
        </button>

        <button className="dn-nav-item">
          <span>◷</span> Recent
        </button>

        <button className="dn-nav-item">
          <span>☆</span> Favorites
        </button>

        <div className="dn-chat-heading">
          <span>CHATS</span>
          <button className="dn-small-plus" aria-label="New chat">
            ＋
          </button>
        </div>

        <label className="dn-search">
          <span>⌕</span>
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search chats"
          />
        </label>

        <div className="dn-chat-list">
          {filteredChats.map(chat => {
            const chatMessages = messagesByChat[chat.id] ?? [];
            const lastMessage = chatMessages[chatMessages.length - 1];

            return (
              <button
                key={chat.id}
                className={`dn-chat-row ${activeChat === chat.id ? 'selected' : ''}`}
                onClick={() => selectChat(chat.id)}
              >
                <span className={`dn-avatar ${chat.color}`}>
                  {chat.initials}
                  {chat.online && <i />}
                </span>

                <span className="dn-chat-row-copy">
                  <strong>{chat.title}</strong>
                  <small>
                    {lastMessage?.text ?? chat.preview}
                  </small>
                </span>

                <span className="dn-chat-meta">
                  <small>{lastMessage?.time ?? chat.time}</small>
                  {chat.unread ? <b>{chat.unread}</b> : null}
                </span>
              </button>
            );
          })}

          {filteredChats.length === 0 && (
            <p className="dn-empty-search">No chats found</p>
          )}
        </div>

        <div className="dn-profile">
          <span className="dn-avatar profile">AS</span>
          <div>
            <strong>Ankit Srivastava</strong>
            <small>
              <i className="dn-status-dot" /> Available
            </small>
          </div>
          <button className="dn-icon-btn" aria-label="Profile options">
            ···
          </button>
        </div>
      </aside>

      {/* Main conversation */}
      <main className="dn-conversation">

        <header className="dn-chat-header">

          <button
            className="dn-mobile-menu"
            onClick={() => setShowSidebar(true)}
            aria-label="Open chats"
          >
            ☰
          </button>

          <span className={`dn-avatar large ${currentChat.color}`}>
            {currentChat.initials}
          </span>

          <div className="dn-header-title">
            <h1>{currentChat.title}</h1>
            <p>
              <span className="dn-status-dot" />
              4 members · {currentChat.subtitle}
            </p>
          </div>

          <div className="dn-header-actions">
            <button className="dn-header-btn" title="Search">⌕</button>
            <button className="dn-header-btn" title="Call">♧</button>
            <button className="dn-header-btn" title="Add people">♙</button>

            <span className="dn-header-divider" />

            <button
              className={`dn-header-btn ${showInfo ? 'active' : ''}`}
              onClick={() => setShowInfo(previous => !previous)}
              title="Open details"
            >
              ⓘ
            </button>

            <button className="dn-header-btn" title="More options">
              ···
            </button>
          </div>
        </header>

        <div className="dn-tabs">
          <button
            className={activeTab === 'chat' ? 'active' : ''}
            onClick={() => setActiveTab('chat')}
          >
            Chat
          </button>

          <button
            className={activeTab === 'files' ? 'active' : ''}
            onClick={() => setActiveTab('files')}
          >
            Shared files
          </button>

          <button className="dn-add-tab">＋</button>
        </div>

        {activeTab === 'chat' ? (
          <>
            <div className="dn-message-area">

              <div className="dn-date-divider">
                <span>Today</span>
              </div>

              {messages.map(message => (
                <article
                  key={message.id}
                  className={`dn-message ${message.mine ? 'mine' : ''}`}
                >
                  {!message.mine && (
                    <span
                      className={`dn-avatar message-avatar ${
                        message.initials === 'PS' ? 'rose' : 'blue'
                      }`}
                    >
                      {message.initials}
                    </span>
                  )}

                  <div className="dn-message-content">
                    <div className="dn-message-meta">
                      <strong>{message.author}</strong>
                      <span>{message.time}</span>
                    </div>

                    <div className="dn-bubble">
                      {message.text}
                    </div>

                    {message.reactions && (
                      <div className="dn-reactions">
                        {message.reactions.map(reaction => (
                          <span key={reaction}>{reaction}</span>
                        ))}
                        <button aria-label="Add reaction">＋</button>
                      </div>
                    )}
                  </div>

                  {message.mine && (
                    <span className="dn-avatar message-avatar profile">
                      AS
                    </span>
                  )}
                </article>
              ))}

              {messages.length === 0 && (
                <div className="dn-empty-chat">
                  <div className="dn-files-icon">✉</div>
                  <h2>Start a conversation</h2>
                  <p>Send the first message in {currentChat.title}.</p>
                </div>
              )}

              <div ref={messageEndRef} />
            </div>

            <div className="dn-composer-wrap">
              <div className="dn-composer">
                <textarea
                  value={draft}
                  onChange={event => updateDraft(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={`Message ${currentChat.title}`}
                  rows={1}
                />

                <div className="dn-composer-toolbar">
                  <div>
                    <button title="Format">A̲</button>
                    <button title="Attach file">＋</button>
                    <button title="Emoji">☺</button>
                    <button title="More options">···</button>
                  </div>

                  <div className="dn-send-group">
                    <span>Enter to send</span>
                    <button
                      className="dn-send-btn"
                      onClick={sendMessage}
                      disabled={!draft.trim()}
                      aria-label="Send message"
                    >
                      ➤
                    </button>
                  </div>
                </div>
              </div>

              <p className="dn-composer-hint">
                Shift + Enter for a new line
              </p>
            </div>
          </>
        ) : (
          <div className="dn-files-view">
            <div className="dn-files-icon">▧</div>
            <h2>Shared files</h2>
            <p>Files shared in this conversation will appear here.</p>
          </div>
        )}
      </main>

      {/* Chat details */}
      {showInfo && (
        <aside className="dn-info-panel">

          <div className="dn-info-top">
            <h2>Chat details</h2>
            <button
              className="dn-icon-btn"
              onClick={() => setShowInfo(false)}
              aria-label="Close details"
            >
              ×
            </button>
          </div>

          <div className="dn-info-hero">
            <span className={`dn-avatar hero ${currentChat.color}`}>
              {currentChat.initials}
            </span>

            <h3>{currentChat.title}</h3>
            <p>{currentChat.subtitle}</p>

            <div className="dn-info-actions">
              <button><span>♙</span> Add people</button>
              <button><span>⌕</span> Find</button>
            </div>
          </div>

          <div className="dn-info-section">
            <div className="dn-info-section-title">
              <strong>Members</strong>
              <button>View all</button>
            </div>

            <div className="dn-member">
              <span className="dn-avatar rose">PS</span>
              <div><strong>Priya Sharma</strong><small>Available</small></div>
              <span className="dn-online-dot" />
            </div>

            <div className="dn-member">
              <span className="dn-avatar blue">RV</span>
              <div><strong>Rahul Verma</strong><small>Available</small></div>
              <span className="dn-online-dot" />
            </div>

            <div className="dn-member">
              <span className="dn-avatar profile">AS</span>
              <div><strong>Ankit Srivastava</strong><small>You · Available</small></div>
              <span className="dn-online-dot" />
            </div>

            <div className="dn-member">
              <span className="dn-avatar green">NK</span>
              <div><strong>Neha Kapoor</strong><small>Offline</small></div>
            </div>
          </div>

          <div className="dn-info-section">
            <div className="dn-info-section-title">
              <strong>Shared</strong>
              <button>See all</button>
            </div>

            <div className="dn-shared-item">
              <span className="dn-file-type pdf">PDF</span>
              <div>
                <strong>Project_requirements.pdf</strong>
                <small>Shared yesterday</small>
              </div>
            </div>

            <div className="dn-shared-item">
              <span className="dn-file-type doc">DOC</span>
              <div>
                <strong>API_design_notes.docx</strong>
                <small>Shared Monday</small>
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}