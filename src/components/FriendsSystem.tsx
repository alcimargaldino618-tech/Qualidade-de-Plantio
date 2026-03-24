import React, { useState, useEffect } from 'react';
import { User, Friend } from '../types';
import { Search, UserPlus, UserCheck, UserX, Users, Clock, Check, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface FriendsSystemProps {
  currentUser: User | null;
}

export const FriendsSystem: React.FC<FriendsSystemProps> = ({ currentUser }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const fetchFriends = async () => {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/friends', {
        headers: { 'x-user-email': currentUser.email }
      });
      const data = await res.json();
      setFriends(data);
    } catch (error) {
      console.error('Failed to fetch friends:', error);
    }
  };

  useEffect(() => {
    fetchFriends();
  }, [currentUser]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(searchQuery)}`, {
        headers: { 'x-user-email': currentUser.email }
      });
      const data = await res.json();
      setSearchResults(data);
    } catch (error) {
      console.error('Search failed:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const sendRequest = async (targetUserId: number) => {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-email': currentUser.email 
        },
        body: JSON.stringify({ targetUserId }),
      });
      if (res.ok) {
        fetchFriends();
        setSearchResults(prev => prev.filter(u => u.id !== targetUserId));
      }
    } catch (error) {
      console.error('Failed to send request:', error);
    }
  };

  const respondToRequest = async (targetUserId: number, action: 'accept' | 'decline') => {
    if (!currentUser) return;
    try {
      const res = await fetch('/api/friends/respond', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-email': currentUser.email 
        },
        body: JSON.stringify({ targetUserId, action }),
      });
      if (res.ok) {
        fetchFriends();
      }
    } catch (error) {
      console.error('Failed to respond to request:', error);
    }
  };

  const pendingRequests = friends.filter(f => f.status === 'pending' && f.action_user_id !== currentUser?.id);
  const sentRequests = friends.filter(f => f.status === 'pending' && f.action_user_id === currentUser?.id);
  const acceptedFriends = friends.filter(f => f.status === 'accepted');

  return (
    <div className="space-y-8">
      {/* Search Section */}
      <section className="bg-white p-6 rounded-3xl shadow-sm border border-black/5">
        <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
          <Search className="w-5 h-5 text-emerald-500" />
          Encontrar Amigos
        </h3>
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400" />
            <input
              type="text"
              placeholder="Buscar por nome ou email..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-zinc-50 border border-zinc-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching}
            className="px-6 py-3 bg-zinc-900 text-white rounded-2xl text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 transition-all active:scale-95 disabled:opacity-50"
          >
            {isSearching ? 'Buscando...' : 'Buscar'}
          </button>
        </form>

        <AnimatePresence>
          {searchResults.length > 0 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-6 space-y-2"
            >
              {searchResults.map(user => (
                <div key={user.id} className="flex items-center justify-between p-4 bg-zinc-50 rounded-2xl border border-zinc-100">
                  <div>
                    <p className="font-bold text-sm text-zinc-900">{user.name}</p>
                    <p className="text-xs text-zinc-500">{user.email}</p>
                  </div>
                  <button
                    onClick={() => sendRequest(user.id)}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-500 text-white rounded-xl text-xs font-bold hover:bg-emerald-600 transition-all active:scale-95"
                  >
                    <UserPlus className="w-4 h-4" />
                    Adicionar
                  </button>
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Pending Requests */}
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-black/5">
          <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            Solicitações Pendentes
          </h3>
          <div className="space-y-3">
            {pendingRequests.length === 0 && (
              <p className="text-sm text-zinc-400 italic">Nenhuma solicitação pendente.</p>
            )}
            {pendingRequests.map(friend => (
              <div key={friend.id} className="flex items-center justify-between p-4 bg-amber-50/50 rounded-2xl border border-amber-100">
                <div>
                  <p className="font-bold text-sm text-zinc-900">{friend.name}</p>
                  <p className="text-xs text-zinc-500">{friend.email}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => respondToRequest(friend.id, 'accept')}
                    className="p-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-all active:scale-95"
                    title="Aceitar"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => respondToRequest(friend.id, 'decline')}
                    className="p-2 bg-zinc-200 text-zinc-600 rounded-lg hover:bg-zinc-300 transition-all active:scale-95"
                    title="Recusar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {sentRequests.length > 0 && (
            <div className="mt-6">
              <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3">Enviadas</h4>
              <div className="space-y-2">
                {sentRequests.map(friend => (
                  <div key={friend.id} className="flex items-center justify-between p-3 bg-zinc-50 rounded-xl border border-zinc-100 opacity-70">
                    <div>
                      <p className="font-bold text-xs text-zinc-900">{friend.name}</p>
                      <p className="text-[10px] text-zinc-500">{friend.email}</p>
                    </div>
                    <span className="text-[10px] font-bold text-zinc-400 uppercase">Aguardando</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Friends List */}
        <section className="bg-white p-6 rounded-3xl shadow-sm border border-black/5">
          <h3 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-500" />
            Meus Amigos
          </h3>
          <div className="space-y-3">
            {acceptedFriends.length === 0 && (
              <p className="text-sm text-zinc-400 italic">Você ainda não tem amigos adicionados.</p>
            )}
            {acceptedFriends.map(friend => (
              <div key={friend.id} className="flex items-center justify-between p-4 bg-zinc-50 rounded-2xl border border-zinc-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center font-bold text-sm">
                    {friend.name.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="font-bold text-sm text-zinc-900">{friend.name}</p>
                    <p className="text-xs text-zinc-500">{friend.email}</p>
                  </div>
                </div>
                <button
                  onClick={() => respondToRequest(friend.id, 'decline')}
                  className="p-2 text-zinc-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                  title="Remover Amigo"
                >
                  <UserX className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
