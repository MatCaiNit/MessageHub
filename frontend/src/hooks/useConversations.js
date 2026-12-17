import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { conversationApi, userApi } from '../api';
import { useSocket } from '../context/SocketContext';

export function useConversations() {
  const { socket } = useSocket();

  const [conversations, setConversations] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchMode, setSearchMode] = useState(false);

  const loadConversations = useCallback(async (reset = false) => {
    try {
      const p = reset ? 1 : page;
      const { data } = await conversationApi.list(p, 20);
      if (reset) {
        setConversations(data.conversations);
        setPage(1);
      } else {
        setConversations((prev) => [...prev, ...data.conversations]);
      }
      setHasMore(data.hasMore);
    } catch (err) {
      console.error('useConversations load:', err);
    }
  }, [page]);

  // Load khi component mount lan dau
  useEffect(() => { loadConversations(true); }, []);

  // Cap nhat khi co tin nhan moi tu socket
  useEffect(() => {
    if (!socket) return;
    const handler = () => loadConversations(true);
    socket.on('receive_message', handler);
    return () => socket.off('receive_message', handler);
  }, [socket]);

  // Cap nhat danh sach NGAY khi nhom thay doi (tao nhom, duoc them, roi nhom, bi xoa,
  // doi ten), khong phai cho tin nhan moi hay mo lai man hinh.
  useEffect(() => {
    if (!socket) return;

    // Them/cap nhat the ngay bang du lieu di kem su kien, roi tai lai de dong bo thu tu
    const upsert = (payload) => {
      const conv = payload?.conversation;
      if (conv?._id) {
        setConversations((prev) => [conv, ...prev.filter((c) => c._id !== conv._id)]);
      }
      loadConversations(true);
    };

    // An the ngay khi minh roi nhom / bi xoa khoi nhom
    const remove = (payload) => {
      const id = String(payload?.conversationId || '');
      if (id) setConversations((prev) => prev.filter((c) => String(c._id) !== id));
    };

    // Thanh vien khac vao/ra: chi can tai lai (so thanh vien, quan tri vien moi)
    const refresh = () => loadConversations(true);

    socket.on('group_created', upsert);
    socket.on('conversation_added', upsert);
    socket.on('group_updated', upsert);
    socket.on('conversation_removed', remove);
    socket.on('group_member_joined', refresh);
    socket.on('group_member_left', refresh);
    socket.on('group_member_kicked', refresh);
    return () => {
      socket.off('group_created', upsert);
      socket.off('conversation_added', upsert);
      socket.off('group_updated', upsert);
      socket.off('conversation_removed', remove);
      socket.off('group_member_joined', refresh);
      socket.off('group_member_left', refresh);
      socket.off('group_member_kicked', refresh);
    };
  }, [socket]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadConversations(true);
    setRefreshing(false);
  };

  const loadMore = async () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    const next = page + 1;
    try {
      const { data } = await conversationApi.list(next, 20);
      setConversations((prev) => [...prev, ...data.conversations]);
      setPage(next);
      setHasMore(data.hasMore);
    } catch (err) {
      console.error('useConversations loadMore:', err);
    } finally {
      setLoadingMore(false);
    }
  };

  // Tim kiem user theo username
  const searchUsers = async (q) => {
    setSearchQuery(q);
    if (!q.trim()) { setSearchResults([]); return; }
    setSearching(true);
    try {
      const { data } = await userApi.search(q.trim());
      setSearchResults(data);
    } catch (_) {}
    setSearching(false);
  };

  // Tao conversation moi voi 1 user, tra ve conversation da tao
  const startConversation = async (user) => {
    try {
      const { data } = await conversationApi.create(user._id);
      setSearchQuery('');
      setSearchResults([]);
      setSearchMode(false);
      return data;
    } catch (err) {
      Alert.alert('Lỗi', err.response?.data?.message || err.message);
      return null;
    }
  };

  const toggleSearchMode = () => {
    setSearchMode((v) => !v);
    setSearchQuery('');
    setSearchResults([]);
  };

  return {
    conversations,
    hasMore,
    loadingMore,
    refreshing,
    searchQuery,
    searchResults,
    searching,
    searchMode,
    onRefresh,
    loadMore,
    searchUsers,
    startConversation,
    toggleSearchMode,
  };
}