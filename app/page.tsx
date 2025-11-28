"use client";

import { useState, useEffect } from "react";

const RAW_API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const API_BASE_URL = RAW_API_BASE_URL.replace(/\/$/, "");
const API_MODE = (process.env.NEXT_PUBLIC_API_MODE || "mock").toLowerCase();
const IS_MOCK_MODE = API_MODE === "mock";

const buildApiUrl = (path: string) => `${API_BASE_URL}${path}`;

const MOCK_USER = {
  _id: "mock-juan",
  name: "Juan",
  email: "juan@test.com",
  password: "Juan",
};

const MOCK_USERS: User[] = [
  { _id: "mock-juan", name: "Juan", email: "juan@test.com" },
  { _id: "mock-camilo", name: "Camilo", email: "camilo@test.com" },
  { _id: "mock-sebastian", name: "Sebastian", email: "bula@gmail.com" },
];

const MOCK_MESSAGES: Record<string, { text: string; time: string; avatar: string; userName?: string }[]> = {
  General: [
    { text: "Bienvenido al chat general 👋", time: "09:00", avatar: "https://randomuser.me/api/portraits/lego/1.jpg", userName: "Bot" },
    { text: "Recuerda ser amable con todos 🙂", time: "09:05", avatar: "https://randomuser.me/api/portraits/lego/1.jpg", userName: "Bot" },
  ],
};

const getMockMessages = (groupName: string) => MOCK_MESSAGES[groupName] || [];

const extractArrayPayload = (payload: any) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

const extractEntityPayload = (payload: any) => payload?.data || payload?.user || payload;

const parseJsonResponse = async (response: Response) => {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }

  const text = await response.text();
  throw new Error(
    `Respuesta no JSON (${response.status} ${response.statusText}): ${text.slice(0, 200)}`
  );
};

interface User {
  _id: string;
  name: string;
  email: string;
}

export default function Home() {
  const [users, setUsers] = useState<User[]>([]);
  const [currentScreen, setCurrentScreen] = useState("login");
  const [currentTab, setCurrentTab] = useState("chats");
  const [chatTitle, setChatTitle] = useState("");
  const [originalGroupName, setOriginalGroupName] = useState("");
  const [messageInput, setMessageInput] = useState("");

  // Chat grupal normal
  const [messages, setMessages] = useState<{ text: string; time: string; avatar: string; userName?: string }[]>([]);

  // Chat privado de producto (totalmente separado)
  const [isPrivateProductChat, setIsPrivateProductChat] = useState(false);
  const [privateMessages, setPrivateMessages] = useState<{ text: string; time: string; avatar: string }[]>([]);

  const [loggedInUser, setLoggedInUser] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [showGroupContent, setShowGroupContent] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showGroupTab, setShowGroupTab] = useState(false);
  
  // Estados para el perfil
  const [userName, setUserName] = useState("Usuario");
  const [userEmail, setUserEmail] = useState("");
  const [isEditingName, setIsEditingName] = useState(false);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [userGroups, setUserGroups] = useState<string[]>([]);

  useEffect(() => {
    if (IS_MOCK_MODE) {
      setUsers(MOCK_USERS);
      return;
    }

    const loadUsers = async () => {
      try {
        const response = await fetch(buildApiUrl("/api/users"));
        const payload = await parseJsonResponse(response);
        setUsers(extractArrayPayload(payload));
      } catch (error) {
        console.error("Error al cargar usuarios:", error);
        setUsers([]);
      }
    };

    loadUsers();
  }, []);

  const showRegisterScreen = () => setCurrentScreen("registerScreen");

  const showGroupList = () => {
    setCurrentScreen("groupList");
    setCurrentTab("chats");
    setShowGroupContent(false);
    setSelectedCategory(null);
    setIsPrivateProductChat(false);
    setShowGroupTab(false);
  };

  const showChat = async (groupName: string) => {
    setCurrentScreen("chat");
    setChatTitle(groupName);
    setOriginalGroupName(groupName);
    setShowGroupContent(false);
    setSelectedCategory(null);
    setIsPrivateProductChat(false);
    setShowGroupTab(false);
    
    // Cargar mensajes desde MongoDB
    if (IS_MOCK_MODE) {
      setMessages(getMockMessages(groupName));
      return;
    }

    try {
      const response = await fetch(buildApiUrl(`/api/messages/${encodeURIComponent(groupName)}`));
      const data = await parseJsonResponse(response);
      const rawMessages = extractArrayPayload(data);

      const formattedMessages = rawMessages.map((msg: any) => ({
        text: msg.text,
        time: new Date(msg.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        avatar: msg.avatar || "https://randomuser.me/api/portraits/lego/1.jpg",
        userName: msg.userName || msg.userEmail,
      }));

      setMessages(formattedMessages);
    } catch (error) {
      console.error("Error al cargar mensajes:", error);
      setMessages([]);
    }
  };

  const toggleGroupContent = () => {
    setShowGroupContent(!showGroupContent);
    setSelectedCategory(null);
  };

  const goBack = () => {
    if (showGroupContent) {
      setShowGroupContent(false);
      setSelectedCategory(null);
      setChatTitle(originalGroupName);
    } else {
      showGroupList();
    }
  };
  const goBackToNav = () => showGroupList();

  const sendMessage = async () => {
    if (!messageInput.trim() || !loggedInUser) return;

    const messageText = messageInput.trim();
    setMessageInput("");

    if (isPrivateProductChat || IS_MOCK_MODE) {
      // Para chat privado, solo guardar localmente
      const newMsg = {
        text: messageText,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        avatar: "https://randomuser.me/api/portraits/lego/1.jpg",
      };
      if (isPrivateProductChat) {
        setPrivateMessages([...privateMessages, newMsg]);
      } else {
        setMessages([...messages, { ...newMsg, userName }]);
      }
    } else {
      // Para chat grupal, guardar en MongoDB
      try {
        const response = await fetch(buildApiUrl("/api/messages"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            groupName: originalGroupName || chatTitle,
            text: messageText,
            userEmail: loggedInUser,
            userName: userName,
            avatar: "https://randomuser.me/api/portraits/lego/1.jpg",
          }),
        });

        const data = await parseJsonResponse(response);
        if (!response.ok || data.success === false) {
          throw new Error(data.message || "Error desconocido");
        }

        const savedMessage = extractEntityPayload(data);
        const newMsg = {
          text: savedMessage?.text || messageText,
          time: new Date(savedMessage?.time || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          avatar: savedMessage?.avatar || "https://randomuser.me/api/portraits/lego/1.jpg",
          userName: savedMessage?.userName || userName,
        };
        setMessages([...messages, newMsg]);
      } catch (error) {
        console.error("Error al enviar mensaje:", error);
        alert("No se pudo enviar el mensaje. Verifica la conexión al servidor.");
        setMessageInput(messageText); // Restaurar el mensaje si falla
      }
    }
  };

  const navigate = (section: string) => {
    if (loggedInUser) {
      if (section === "chats") showGroupList();
      else {
        setCurrentScreen(`${section}Content`);
        setCurrentTab(section);
      }
    } else {
      alert("Por favor, inicia sesión primero.");
    }
  };

  const login = async (email: string, password: string) => {
    if (IS_MOCK_MODE) {
      if (email === MOCK_USER.email && password === MOCK_USER.password) {
        setLoggedInUser(MOCK_USER.email);
        setUserEmail(MOCK_USER.email);
        setUserName(MOCK_USER.name);
        setUserGroups(["Juegos", "Tecnología", "Memes Diarios"]);
        showGroupList();
      } else {
        alert("Usuario o contraseña incorrectos.");
      }
      return;
    }

    const loginEndpoints = ["/api/users/login", "/api/login"];
    let lastErrorMessage = "Usuario o contraseña incorrectos.";

    for (const endpoint of loginEndpoints) {
      try {
        const response = await fetch(buildApiUrl(endpoint), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email, password }),
        });

        if (response.status === 404) {
          console.warn(`Endpoint no disponible (${endpoint}) - código 404`);
          continue;
        }

        const data = await parseJsonResponse(response);

        if (!response.ok || data.success === false) {
          lastErrorMessage = data.message || response.statusText || lastErrorMessage;
          console.warn(`Login falló en ${endpoint}: ${lastErrorMessage}`);
          continue;
        }

        const userData = extractEntityPayload(data);
        if (!userData?.email) {
          lastErrorMessage = "Respuesta del servidor inválida.";
          continue;
        }

        setLoggedInUser(userData.email);
        setUserEmail(userData.email);
        setUserName(userData.name || userData.email);
        setUserGroups(["Juegos", "Tecnología", "Memes Diarios"]);
        showGroupList();
        return;
      } catch (error) {
        console.error(`Error en login (${endpoint}):`, error);
        lastErrorMessage = error instanceof Error ? error.message : lastErrorMessage;
      }
    }

    alert(lastErrorMessage || "No se pudo conectar al servidor. Verifica que el servidor esté corriendo.");
  };

  const logout = () => {
    setLoggedInUser(null);
    setCurrentScreen("login");
  };

  const createGroup = () => {
    const newGroup = prompt("Ingresa el nombre del nuevo grupo:");
    if (newGroup) alert(`Grupo "${newGroup}" creado exitosamente!`);
  };

  const allGroups = [
    "Juegos", "Cine y Series", "Música Urbana", "Tecnología",
    "Memes Diarios", "Fútbol Colombia", "Anime Lovers", "Cocina Fácil"
  ];

  // ABRIR CHAT PRIVADO DE COMPRA
  const askAboutProduct = (sellerName: string) => {
    setIsPrivateProductChat(true);
    setShowGroupContent(false);
    setChatTitle(`Compra con ${sellerName}`);
    setPrivateMessages([
      { text: "¡Hola! Me interesa tu producto", time: "Ahora", avatar: "https://randomuser.me/api/portraits/lego/1.jpg" },
      { text: "¿Todavía está disponible?", time: "Ahora", avatar: "https://randomuser.me/api/portraits/lego/1.jpg" },
    ]);
  };

  const backFromPrivateChat = () => {
    setIsPrivateProductChat(false);
    setPrivateMessages([]);
    setShowGroupContent(true);
    setSelectedCategory("Compras");
    setChatTitle(originalGroupName);
  };

  return (
    <div className="font-sans bg-gradient-to-br from-gray-900 via-purple-900 to-gray-900 text-white min-h-screen flex flex-col">
      {/* Header */}
      {(currentScreen !== "login" && currentScreen !== "registerScreen") && (
        <div className="p-4 bg-black/50 backdrop-blur-lg border-b border-purple-500/30 flex justify-between items-center shadow-2xl">
          <h2 className="text-xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
            {loggedInUser ? loggedInUser.split("@")[0] : "Usuario"}
          </h2>
          <button
            onClick={logout}
            className="px-6 py-2 bg-gradient-to-r from-red-600 to-pink-600 rounded-full hover:from-red-700 hover:to-pink-700 transition-all shadow-lg"
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-6 pb-20">
        {/* Login */}
        <div className={`space-y-6 ${currentScreen === "login" ? "block" : "hidden"}`}>
          <div className="text-center">
            <img
              src="https://images.unsplash.com/photo-1634942537034-253176d7703c?w=200&h=200&fit=crop&crop=face"
              alt="TEMATIKA Logo"
              className="w-32 h-32 mx-auto mb-4 rounded-full shadow-2xl ring-4 ring-purple-600"
            />
            <h2 className="text-6xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              TEMATIKA
            </h2>
          </div>
          <input type="text" placeholder="Email" id="login-email" className="w-full p-5 bg-gray-800/80 border border-purple-500/30 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-purple-500" />
          <input type="password" placeholder="Contraseña" id="login-pass" className="w-full p-5 bg-gray-800/80 border border-purple-500/30 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-purple-500" />
          <button
            onClick={() => {
              const email = (document.getElementById("login-email") as HTMLInputElement).value;
              const pass = (document.getElementById("login-pass") as HTMLInputElement).value;
              login(email, pass);
            }}
            className="w-full p-5 bg-gradient-to-r from-purple-600 to-pink-600 rounded-xl font-bold text-xl hover:from-purple-700 hover:to-pink-700 transition-all shadow-2xl"
          >
            Iniciar sesión
          </button>
          <button onClick={showRegisterScreen} className="w-full p-5 bg-gray-800/80 rounded-xl font-medium hover:bg-gray-700 transition-all">
            Registrarme
          </button>
        </div>

        {/* Register */}
        <div className={`space-y-6 ${currentScreen === "registerScreen" ? "block" : "hidden"}`}>
          <div className="text-center">
            <img
              src="https://images.unsplash.com/photo-1634942537034-253176d7703c?w=200&h=200&fit=crop&crop=face"
              alt="TEMATIKA Logo"
              className="w-32 h-32 mx-auto mb-4 rounded-full shadow-2xl ring-4 ring-purple-600"
            />
            <h2 className="text-6xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              TEMATIKA
            </h2>
          </div>
          <input type="text" placeholder="Nombre" className="w-full p-5 bg-gray-800/80 border border-purple-500/30 rounded-xl text-white" />
          <input type="email" placeholder="Email" className="w-full p-5 bg-gray-800/80 border border-purple-500/30 rounded-xl text-white" />
          <input type="password" placeholder="Contraseña" className="w-full p-5 bg-gray-800/80 border border-purple-500/30 rounded-xl text-white" />
          <input type="password" placeholder="Repetir contraseña" className="w-full p-5 bg-gray-800/80 border border-purple-500/30 rounded-xl text-white" />
          <button onClick={showGroupList} className="w-full p-5 bg-gradient-to-r from-purple-600 to-pink-600 rounded-xl font-bold text-xl hover:from-purple-700 hover:to-pink-700 transition-all shadow-2xl">
            Registrarme
          </button>
        </div>

        {/* Group List */}
        <div className={`${currentScreen === "groupList" ? "block" : "hidden"}`}>
          <div className="flex justify-between items-center mb-8">
            <h2 className="text-4xl font-bold bg-gradient-to-r from-purple-400 via-pink-400 to-purple-400 bg-clip-text text-transparent animate-pulse">Explora</h2>
            <button 
              onClick={createGroup} 
              className="px-8 py-4 bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 rounded-full hover:from-purple-700 hover:via-pink-700 hover:to-purple-700 transition-all shadow-2xl hover:shadow-purple-500/50 hover:scale-110 font-bold text-lg flex items-center gap-2"
            >
              <span className="text-2xl">+</span>
              <span>Nuevo</span>
            </button>
          </div>
          <div className="grid grid-cols-2 gap-6">
            {allGroups.map((name) => {
              const groupStyles = {
                "Juegos": "from-blue-600 via-purple-600 to-pink-600",
                "Cine y Series": "from-red-600 via-orange-600 to-yellow-600",
                "Música Urbana": "from-green-600 via-emerald-600 to-teal-600",
                "Tecnología": "from-cyan-600 via-blue-600 to-indigo-600",
                "Memes Diarios": "from-yellow-600 via-orange-600 to-red-600",
                "Fútbol Colombia": "from-yellow-500 via-blue-500 to-red-500",
                "Anime Lovers": "from-pink-600 via-purple-600 to-indigo-600",
                "Cocina Fácil": "from-orange-600 via-red-600 to-pink-600"
              };
              return (
                <div
                  key={name}
                  onClick={() => showChat(name)}
                  className={`bg-gradient-to-br ${groupStyles[name as keyof typeof groupStyles]} p-8 rounded-3xl cursor-pointer transition-all hover:scale-105 hover:shadow-2xl hover:shadow-purple-500/50 border-2 border-white/20 backdrop-blur-lg relative overflow-hidden group`}
                >
                  <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                  <div className="flex flex-col items-center space-y-4 relative z-10">
                    <div className="text-7xl mb-2 transform group-hover:scale-110 transition-transform filter drop-shadow-2xl">
                      {name === "Juegos" && "🎮"}
                      {name === "Cine y Series" && "🎬"}
                      {name === "Música Urbana" && "🎵"}
                      {name === "Tecnología" && "📱"}
                      {name === "Memes Diarios" && "😂"}
                      {name === "Fútbol Colombia" && "⚽"}
                      {name === "Anime Lovers" && "👾"}
                      {name === "Cocina Fácil" && "🍳"}
                    </div>
                    <h3 className="text-2xl font-bold text-white drop-shadow-lg">{name}</h3>
                    <div className="flex items-center gap-2 text-white/90 font-medium text-sm bg-white/20 px-4 py-2 rounded-full backdrop-blur-sm">
                      <span>Ver chat</span>
                      <span className="transform group-hover:translate-x-1 transition-transform">→</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Pantalla de Chat */}
        <div className={`${currentScreen === "chat" ? "block" : "hidden"}`}>
          {/* Cabecera */}
          <div className="flex items-center justify-between mb-6 p-4 bg-gradient-to-r from-black/60 via-purple-900/40 to-black/60 backdrop-blur-lg rounded-2xl border border-purple-500/30 shadow-xl">
            <button
              onClick={isPrivateProductChat ? backFromPrivateChat : goBack}
              className="text-purple-400 hover:text-purple-300 text-3xl w-12 h-12 flex items-center justify-center rounded-full hover:bg-purple-500/20 transition-all hover:scale-110"
            >
              ←
            </button>
            <h2 className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">{chatTitle}</h2>
            <div className="w-12 h-12 bg-gradient-to-br from-purple-500 via-pink-500 to-purple-600 rounded-full ring-2 ring-purple-400/50 shadow-lg"></div>
          </div>

          {/* CHAT PRIVADO DE PRODUCTO */}
          {isPrivateProductChat && (
            <>
              <div className="space-y-4 mb-20">
                {privateMessages.map((msg, i) => (
                  <div key={i} className="flex items-start space-x-3 group">
                    <img src={msg.avatar} alt="avatar" className="w-12 h-12 rounded-full ring-2 ring-purple-500 shadow-lg group-hover:ring-purple-400 transition-all" />
                    <div className="bg-gradient-to-r from-purple-800/90 via-pink-800/90 to-purple-800/90 p-4 rounded-2xl rounded-tl-none max-w-xs shadow-xl border border-purple-500/30 hover:border-purple-400/50 transition-all">
                      <p className="font-medium text-white">{msg.text}</p>
                      <p className="text-xs text-purple-300 mt-2 opacity-70">{msg.time}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="fixed bottom-20 left-6 right-6 bg-gradient-to-r from-black/80 via-purple-900/40 to-black/80 backdrop-blur-xl p-4 rounded-2xl flex items-center space-x-3 border-2 border-purple-500/40 shadow-2xl">
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && sendMessage()}
                  placeholder="Escribe sobre el producto..."
                  className="flex-1 bg-gray-800/90 text-white p-4 rounded-full focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-gray-700/90 transition-all"
                />
                <button onClick={sendMessage} className="bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 p-4 rounded-full hover:from-purple-700 hover:via-pink-700 hover:to-purple-700 transition-all shadow-lg hover:shadow-purple-500/50 hover:scale-110 font-bold text-white min-w-[100px]">
                  Enviar ✉️
                </button>
              </div>
            </>
          )}

          {/* CHAT GRUPAL NORMAL */}
          {!showGroupContent && !isPrivateProductChat && (
            <>
              {/* Pestaña del grupo dentro del chat */}
              <div className="mb-6 flex gap-3 bg-gray-800/40 backdrop-blur-lg p-2 rounded-2xl border border-purple-500/20">
                <button
                  onClick={() => setShowGroupTab(false)}
                  className={`px-6 py-3 rounded-xl transition-all font-semibold flex-1 ${
                    !showGroupTab
                      ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/50 scale-105"
                      : "bg-transparent text-gray-400 hover:text-white hover:bg-gray-700/50"
                  }`}
                >
                  💬 Chat
                </button>
                <button
                  onClick={() => setShowGroupTab(true)}
                  className={`px-6 py-3 rounded-xl transition-all font-semibold flex-1 ${
                    showGroupTab
                      ? "bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/50 scale-105"
                      : "bg-transparent text-gray-400 hover:text-white hover:bg-gray-700/50"
                  }`}
                >
                  📁 {chatTitle}
                </button>
              </div>

              {/* Contenido de la pestaña del grupo */}
              {showGroupTab && (
                <div className="space-y-6 mb-20">
                  <div className="grid grid-cols-2 gap-6">
                    {["Compras", "Imágenes", "Videos", "Destacados"].map((cat) => {
                      const categoryConfig = {
                        "Compras": { 
                          gradient: "from-yellow-500 via-orange-500 to-red-500",
                          emoji: "🛒",
                          hover: "hover:shadow-yellow-500/50"
                        },
                        "Imágenes": { 
                          gradient: "from-blue-500 via-cyan-500 to-teal-500",
                          emoji: "🖼️",
                          hover: "hover:shadow-blue-500/50"
                        },
                        "Videos": { 
                          gradient: "from-red-500 via-pink-500 to-rose-500",
                          emoji: "🎥",
                          hover: "hover:shadow-red-500/50"
                        },
                        "Destacados": { 
                          gradient: "from-purple-500 via-indigo-500 to-blue-500",
                          emoji: "⭐",
                          hover: "hover:shadow-purple-500/50"
                        }
                      };
                      const config = categoryConfig[cat as keyof typeof categoryConfig];
                      return (
                        <button
                          key={cat}
                          onClick={() => {
                            setSelectedCategory(cat);
                            setShowGroupContent(true);
                            setShowGroupTab(false);
                          }}
                          className={`bg-gradient-to-br ${config.gradient} p-8 rounded-3xl flex flex-col items-center space-y-4 transition-all hover:scale-110 hover:shadow-2xl ${config.hover} border-2 border-white/20 backdrop-blur-sm relative overflow-hidden group`}
                        >
                          <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                          <div className="text-7xl mb-2 transform group-hover:rotate-12 transition-transform relative z-10">
                            {config.emoji}
                          </div>
                          <p className="text-2xl font-bold text-white drop-shadow-lg relative z-10">{cat}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Chat genérico */}
              {!showGroupTab && (
                <>
                  <div className="space-y-4 mb-20">
                    {messages.map((msg, i) => (
                      <div key={i} className="flex items-start space-x-3 group">
                        <img src={msg.avatar} alt="avatar" className="w-12 h-12 rounded-full ring-2 ring-purple-500 shadow-lg group-hover:ring-purple-400 transition-all" />
                        <div className="bg-gradient-to-r from-purple-800/90 via-pink-800/90 to-purple-800/90 p-4 rounded-2xl rounded-tl-none max-w-xs shadow-xl border border-purple-500/30 hover:border-purple-400/50 transition-all">
                          <p className="font-medium text-white">{msg.text}</p>
                          <p className="text-xs text-purple-300 mt-2 opacity-70">{msg.time}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="fixed bottom-20 left-6 right-6 bg-gradient-to-r from-black/80 via-purple-900/40 to-black/80 backdrop-blur-xl p-4 rounded-2xl flex items-center space-x-3 border-2 border-purple-500/40 shadow-2xl">
                    <input
                      type="text"
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      onKeyPress={(e) => e.key === "Enter" && sendMessage()}
                      placeholder="Escribe un mensaje..."
                      className="flex-1 bg-gray-800/90 text-white p-4 rounded-full focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-gray-700/90 transition-all"
                    />
                    <button onClick={sendMessage} className="bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 p-4 rounded-full hover:from-purple-700 hover:via-pink-700 hover:to-purple-700 transition-all shadow-lg hover:shadow-purple-500/50 hover:scale-110 font-bold text-white min-w-[100px]">
                      Enviar ✉️
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {/* Contenido del grupo (Productos, Imágenes, etc.) */}
          {showGroupContent && !isPrivateProductChat && (
            <div className="space-y-8">
              <button 
                onClick={() => {
                  setShowGroupContent(false);
                  setSelectedCategory(null);
                }} 
                className="text-purple-400 hover:text-purple-300 text-lg mb-4 flex items-center gap-2 px-4 py-2 rounded-xl hover:bg-purple-500/20 transition-all font-semibold group"
              >
                <span className="transform group-hover:-translate-x-1 transition-transform text-2xl">←</span>
                <span>Volver</span>
              </button>

              {/* Productos/Compras */}
              {(selectedCategory === "Productos" || selectedCategory === "Compras") && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 mb-6">
                    <span className="text-4xl">🛒</span>
                    <h3 className="text-3xl font-bold bg-gradient-to-r from-yellow-400 to-orange-400 bg-clip-text text-transparent">Productos en venta</h3>
                  </div>
                  <div className="space-y-5">
                    {[
                      { title: "PS5 Slim", price: 2000000, image: "https://images.unsplash.com/photo-1606149059548-8c5c0e124f85?w=400" },
                      { title: "Nintendo Switch OLED", price: 1400000, image: "https://images.unsplash.com/photo-1571415060792-6b649b3f2c8f?w=400" },
                      { title: "Teclado RGB", price: 360000, image: "https://images.unsplash.com/photo-1618384887929-9d2c5e7e4d0f?w=400" },
                      { title: "Auriculares Gamer", price: 520000, image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400" },
                    ].map((prod, i) => {
                      const formatPrice = (price: number) => {
                        return new Intl.NumberFormat('es-CO', {
                          style: 'currency',
                          currency: 'COP',
                          minimumFractionDigits: 0,
                          maximumFractionDigits: 0,
                        }).format(price);
                      };
                      return (
                        <div key={i} className="bg-gradient-to-br from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-6 rounded-3xl flex items-center justify-between shadow-2xl border-2 border-purple-500/30 hover:border-purple-500/60 transition-all hover:scale-[1.02] group">
                          <div className="flex items-center space-x-6 flex-1">
                            <div className="relative">
                              <img src={prod.image} alt={prod.title} className="w-24 h-24 rounded-2xl object-cover ring-2 ring-purple-500/50 group-hover:ring-purple-500 transition-all shadow-lg" />
                              <div className="absolute -top-2 -right-2 bg-gradient-to-r from-green-500 to-emerald-500 text-white text-xs font-bold px-2 py-1 rounded-full shadow-lg">
                                Nuevo
                              </div>
                            </div>
                            <div>
                              <h4 className="text-xl font-bold text-white mb-1">{prod.title}</h4>
                              <div className="flex items-baseline gap-2">
                                <span className="text-2xl text-green-400 font-bold">{formatPrice(prod.price)}</span>
                                <span className="text-sm text-gray-400 line-through">{formatPrice(prod.price * 1.2)}</span>
                              </div>
                              <p className="text-sm text-purple-400 mt-1">⭐ 4.8 (120 reseñas)</p>
                            </div>
                          </div>
                          <button
                            onClick={() => askAboutProduct("Juan")}
                            className="bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 px-8 py-4 rounded-xl font-bold hover:from-purple-700 hover:via-pink-700 hover:to-purple-700 transition-all shadow-lg hover:shadow-purple-500/50 hover:scale-110 flex items-center gap-2 text-white"
                          >
                            <span>💬</span>
                            <span>Preguntar</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Otras categorías (Imágenes, Videos, Destacados) */}
              {selectedCategory === "Imágenes" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 mb-6">
                    <span className="text-4xl">🖼️</span>
                    <h3 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">Galería de Imágenes</h3>
                  </div>
                  <div className="grid grid-cols-3 gap-4">
                    {Array.from({ length: 9 }, (_, i) => (
                      <div key={i} className="relative group overflow-hidden rounded-2xl shadow-xl hover:shadow-2xl transition-all hover:scale-105">
                        <img src={`https://picsum.photos/300/300?random=${i + 1}`} alt="Imagen" className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedCategory === "Videos" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 mb-6">
                    <span className="text-4xl">🎥</span>
                    <h3 className="text-3xl font-bold bg-gradient-to-r from-red-400 to-pink-400 bg-clip-text text-transparent">Videos Populares</h3>
                  </div>
                  {["Gameplay épico de Fortnite", "Tutorial de Minecraft", "Reseña del nuevo Call of Duty"].map((title, i) => (
                    <div key={i} className="bg-gradient-to-br from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-6 rounded-3xl flex items-center space-x-6 shadow-2xl border-2 border-purple-500/30 hover:border-purple-500/60 transition-all hover:scale-[1.02] group cursor-pointer">
                      <div className="relative bg-gradient-to-br from-red-600 to-pink-600 w-32 h-20 rounded-2xl flex items-center justify-center text-5xl shadow-lg group-hover:scale-110 transition-transform">
                        <span className="absolute inset-0 flex items-center justify-center">▶️</span>
                      </div>
                      <div className="flex-1">
                        <h4 className="text-xl font-bold text-white mb-2">{title}</h4>
                        <div className="flex items-center gap-4 text-sm">
                          <p className="text-purple-400">⏱️ 8:45</p>
                          <p className="text-pink-400">👁️ 125K vistas</p>
                          <p className="text-green-400">👍 2.3K</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedCategory === "Destacados" && (
                <div className="space-y-6">
                  <div className="flex items-center gap-3 mb-6">
                    <span className="text-4xl">⭐</span>
                    <h3 className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-indigo-400 bg-clip-text text-transparent">Contenido Destacado</h3>
                  </div>
                  <div className="bg-gradient-to-br from-purple-600 via-pink-600 to-purple-600 p-8 rounded-3xl text-center shadow-2xl border-2 border-purple-400/50 hover:border-purple-300/70 transition-all hover:scale-[1.02] relative overflow-hidden group">
                    <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <div className="relative z-10">
                      <span className="text-6xl mb-4 block">🏆</span>
                      <h3 className="text-3xl font-bold mb-2 text-white drop-shadow-lg">¡Torneo este sábado!</h3>
                      <p className="text-xl text-white/90">Premio: $500 en skins</p>
                      <button className="mt-4 px-6 py-2 bg-white/20 backdrop-blur-sm rounded-full text-white font-semibold hover:bg-white/30 transition-all">
                        Participar
                      </button>
                    </div>
                  </div>
                  <div className="bg-gradient-to-br from-green-600 via-teal-600 to-emerald-600 p-8 rounded-3xl text-center shadow-2xl border-2 border-green-400/50 hover:border-green-300/70 transition-all hover:scale-[1.02] relative overflow-hidden group">
                    <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                    <div className="relative z-10">
                      <span className="text-6xl mb-4 block">👑</span>
                      <h3 className="text-3xl font-bold mb-2 text-white drop-shadow-lg">Ganador del mes</h3>
                      <p className="text-xl text-white/90 font-semibold">@ProGamer_X</p>
                      <p className="text-sm text-white/80 mt-2">¡Felicidades por tu victoria!</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Resto de pantallas (Search, Notificaciones, Perfil) */}
        <div className={`${currentScreen === "searchContent" ? "block" : "hidden"}`}>
          <div className="flex items-center justify-between mb-6">
            <button onClick={goBackToNav} className="text-purple-400 hover:text-purple-300 text-2xl">←</button>
            <h2 className="text-3xl font-bold">Buscar</h2>
          </div>
          <input
            placeholder="Buscar grupos..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full p-5 bg-gray-800/80 rounded-xl mb-6 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <div className="space-y-4">
            {allGroups
              .filter((g) => g.toLowerCase().includes(searchQuery.toLowerCase()))
              .map((group) => (
                <div key={group} onClick={() => showChat(group)} className="bg-gray-800/80 backdrop-blur-lg p-5 rounded-xl flex items-center space-x-4 cursor-pointer hover:bg-gray-700/80 transition-all">
                  <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-pink-600 rounded-full"></div>
                  <p className="text-xl font-medium">{group}</p>
                </div>
              ))}
          </div>
        </div>

        <div className={`${currentScreen === "notificationsContent" ? "block" : "hidden"}`}>
          <div className="flex items-center justify-between mb-6">
            <button onClick={goBackToNav} className="text-purple-400 hover:text-purple-300 text-2xl">←</button>
            <h2 className="text-3xl font-bold">Notificaciones</h2>
          </div>
          <div className="space-y-4">
            <div className="bg-gradient-to-r from-purple-600 to-pink-600 p-6 rounded-2xl shadow-xl">
              <p className="font-bold text-xl">Nuevo mensaje en Juegos</p>
              <p className="text-sm opacity-90">Hace 2 min</p>
            </div>
            <div className="bg-gray-800/80 p-6 rounded-2xl shadow-xl">
              <p className="font-bold text-xl">@Ana te mencionó en Memes Diarios</p>
              <p className="text-sm text-gray-400">Hace 15 min</p>
            </div>
          </div>
        </div>

        <div className={`${currentScreen === "profileContent" ? "block" : "hidden"}`}>
          <div className="flex items-center justify-between mb-6">
            <button onClick={goBackToNav} className="text-purple-400 hover:text-purple-300 text-2xl w-12 h-12 flex items-center justify-center rounded-full hover:bg-purple-500/20 transition-all">←</button>
            <h2 className="text-3xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">Mi Perfil</h2>
            <div className="w-12"></div>
          </div>

          {/* Información del Usuario */}
          <div className="bg-gradient-to-br from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-8 rounded-3xl text-center mb-6 shadow-2xl border-2 border-purple-500/30">
            <div className="relative inline-block">
              <img src="https://randomuser.me/api/portraits/men/32.jpg" alt="Perfil" className="w-32 h-32 rounded-full mx-auto mb-4 ring-4 ring-purple-500 shadow-xl" />
              <button className="absolute bottom-2 right-2 bg-purple-600 p-2 rounded-full hover:bg-purple-700 transition-all shadow-lg">
                📷
              </button>
            </div>
            <h3 className="text-3xl font-bold text-white mb-2">{userName}</h3>
            <p className="text-purple-400 text-xl">{userEmail || loggedInUser || "email@ejemplo.com"}</p>
            <div className="mt-4 flex justify-center gap-4">
              <div className="bg-purple-500/20 px-4 py-2 rounded-full">
                <span className="text-purple-300 text-sm">👥 {userGroups.length} grupos</span>
              </div>
              <div className="bg-pink-500/20 px-4 py-2 rounded-full">
                <span className="text-pink-300 text-sm">⭐ Miembro desde 2024</span>
              </div>
            </div>
          </div>

          {/* Editar Información */}
          <div className="space-y-4 mb-6">
            <div className="bg-gradient-to-br from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-6 rounded-2xl shadow-xl border-2 border-purple-500/30">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">✏️</span>
                  <h4 className="text-xl font-bold text-white">Nombre</h4>
                </div>
                {!isEditingName ? (
                  <button 
                    onClick={() => setIsEditingName(true)}
                    className="text-purple-400 hover:text-purple-300 text-sm font-semibold px-4 py-2 rounded-lg hover:bg-purple-500/20 transition-all"
                  >
                    Editar
                  </button>
                ) : (
                  <button 
                    onClick={() => setIsEditingName(false)}
                    className="text-green-400 hover:text-green-300 text-sm font-semibold px-4 py-2 rounded-lg hover:bg-green-500/20 transition-all"
                  >
                    Guardar
                  </button>
                )}
              </div>
              {isEditingName ? (
                <input
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  className="w-full bg-gray-700/50 text-white p-3 rounded-xl border border-purple-500/50 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="Ingresa tu nombre"
                />
              ) : (
                <p className="text-gray-300 text-lg">{userName}</p>
              )}
            </div>

            <div className="bg-gradient-to-br from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-6 rounded-2xl shadow-xl border-2 border-purple-500/30">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">📧</span>
                  <h4 className="text-xl font-bold text-white">Correo Electrónico</h4>
                </div>
                {!isEditingEmail ? (
                  <button 
                    onClick={() => setIsEditingEmail(true)}
                    className="text-purple-400 hover:text-purple-300 text-sm font-semibold px-4 py-2 rounded-lg hover:bg-purple-500/20 transition-all"
                  >
                    Editar
                  </button>
                ) : (
                  <button 
                    onClick={() => setIsEditingEmail(false)}
                    className="text-green-400 hover:text-green-300 text-sm font-semibold px-4 py-2 rounded-lg hover:bg-green-500/20 transition-all"
                  >
                    Guardar
                  </button>
                )}
              </div>
              {isEditingEmail ? (
                <input
                  type="email"
                  value={userEmail || loggedInUser || ""}
                  onChange={(e) => {
                    setUserEmail(e.target.value);
                    setLoggedInUser(e.target.value);
                  }}
                  className="w-full bg-gray-700/50 text-white p-3 rounded-xl border border-purple-500/50 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  placeholder="Ingresa tu correo"
                />
              ) : (
                <p className="text-gray-300 text-lg">{userEmail || loggedInUser || "email@ejemplo.com"}</p>
              )}
            </div>
          </div>

          {/* Mis Grupos */}
          <div className="bg-gradient-to-br from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-6 rounded-2xl shadow-xl border-2 border-purple-500/30 mb-6">
            <div className="flex items-center gap-3 mb-4">
              <span className="text-2xl">👥</span>
              <h4 className="text-xl font-bold text-white">Mis Grupos</h4>
              <span className="bg-purple-500/30 text-purple-300 px-3 py-1 rounded-full text-sm font-semibold">
                {userGroups.length}
              </span>
            </div>
            {userGroups.length > 0 ? (
              <div className="space-y-3">
                {userGroups.map((group, i) => (
                  <div 
                    key={i}
                    onClick={() => showChat(group)}
                    className="bg-gradient-to-r from-purple-600/30 to-pink-600/30 p-4 rounded-xl flex items-center justify-between cursor-pointer hover:from-purple-600/50 hover:to-pink-600/50 transition-all border border-purple-500/30 hover:border-purple-400/50"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-pink-600 rounded-xl flex items-center justify-center text-2xl">
                        {group === "Juegos" && "🎮"}
                        {group === "Tecnología" && "📱"}
                        {group === "Memes Diarios" && "😂"}
                        {!["Juegos", "Tecnología", "Memes Diarios"].includes(group) && "💬"}
                      </div>
                      <div>
                        <p className="font-semibold text-white">{group}</p>
                        <p className="text-sm text-purple-300">Miembro activo</p>
                      </div>
                    </div>
                    <span className="text-purple-400">→</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-400 text-center py-4">No estás en ningún grupo aún</p>
            )}
          </div>

          {/* Configuración Adicional */}
          <div className="space-y-3">
            <button className="w-full bg-gradient-to-r from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-4 rounded-xl flex items-center justify-between shadow-xl border-2 border-purple-500/30 hover:border-purple-400/50 transition-all">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🔔</span>
                <span className="font-semibold text-white">Notificaciones</span>
              </div>
              <span className="text-purple-400">→</span>
            </button>
            <button className="w-full bg-gradient-to-r from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-4 rounded-xl flex items-center justify-between shadow-xl border-2 border-purple-500/30 hover:border-purple-400/50 transition-all">
              <div className="flex items-center gap-3">
                <span className="text-2xl">🔒</span>
                <span className="font-semibold text-white">Privacidad y Seguridad</span>
              </div>
              <span className="text-purple-400">→</span>
            </button>
            <button className="w-full bg-gradient-to-r from-gray-800/90 to-gray-900/90 backdrop-blur-lg p-4 rounded-xl flex items-center justify-between shadow-xl border-2 border-purple-500/30 hover:border-purple-400/50 transition-all">
              <div className="flex items-center gap-3">
                <span className="text-2xl">ℹ️</span>
                <span className="font-semibold text-white">Ayuda y Soporte</span>
              </div>
              <span className="text-purple-400">→</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Navigation */}
      {(currentScreen !== "login" && currentScreen !== "registerScreen" && currentScreen !== "chat") && (
        <div className="fixed bottom-0 left-0 right-0 bg-gradient-to-t from-black/90 via-purple-900/50 to-black/90 backdrop-blur-xl border-t-2 border-purple-500/40 p-4 shadow-2xl">
          <div className="max-w-4xl mx-auto flex justify-around items-center">
            <button 
              onClick={() => navigate("chats")} 
              className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all ${
                currentTab === "chats" 
                  ? "text-purple-400 bg-purple-500/20 scale-110" 
                  : "text-gray-400 hover:text-purple-400 hover:bg-purple-500/10"
              }`}
            >
              <span className="text-3xl">{currentTab === "chats" ? "🏠" : "🏡"}</span>
              <span className="text-xs font-semibold">Inicio</span>
            </button>
            <button 
              onClick={() => navigate("search")} 
              className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all ${
                currentTab === "search" 
                  ? "text-purple-400 bg-purple-500/20 scale-110" 
                  : "text-gray-400 hover:text-purple-400 hover:bg-purple-500/10"
              }`}
            >
              <span className="text-3xl">{currentTab === "search" ? "🔍" : "🔎"}</span>
              <span className="text-xs font-semibold">Buscar</span>
            </button>
            <button 
              onClick={() => navigate("notifications")} 
              className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all relative ${
                currentTab === "notifications" 
                  ? "text-purple-400 bg-purple-500/20 scale-110" 
                  : "text-gray-400 hover:text-purple-400 hover:bg-purple-500/10"
              }`}
            >
              <span className="text-3xl">{currentTab === "notifications" ? "🔔" : "🔕"}</span>
              <span className="absolute top-0 right-2 w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
              <span className="text-xs font-semibold">Notif.</span>
            </button>
            <button 
              onClick={() => navigate("profile")} 
              className={`flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all ${
                currentTab === "profile" 
                  ? "text-purple-400 bg-purple-500/20 scale-110" 
                  : "text-gray-400 hover:text-purple-400 hover:bg-purple-500/10"
              }`}
            >
              <span className="text-3xl">{currentTab === "profile" ? "👤" : "👥"}</span>
              <span className="text-xs font-semibold">Perfil</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
