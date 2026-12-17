import React, { useEffect, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Keyboard,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { Icon } from '../utils/icons';
import { C, FONT, RADIUS, SHADOW } from '../utils/theme';
import { messageApi } from '../api';
import { useMessages } from '../hooks/useMessages';
import { useTyping } from '../hooks/useTyping';
import { useSocket } from '../context/SocketContext';
import MessageBubble from '../components/MessageBubble';
import TypingIndicator from '../components/TypingIndicator';
import EmojiPicker from '../components/EmojiPicker';

const MAX_FILE_BYTES = 15 * 1024 * 1024; // khop gioi han 15MB cua backend (multer)

export default function ChatScreen({ route, navigation }) {
  const { conversationId, title, convType } = route.params;
  const [inputValue, setInputValue] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [uploading, setUploading] = useState(false);
  const {
    messages, hasMore, loadingOlder, flatListRef,
    loadMessages, loadOlder, sendMessage, recallMessage, deleteMessage, me,
  } = useMessages(conversationId);
  const { typingText, emitTyping, stopTyping } = useTyping(conversationId, title);

  useEffect(() => {
    navigation.setOptions({
      title,
      headerRight: () => convType === 'group' ? (
        <TouchableOpacity
          onPress={() => navigation.navigate('GroupInfo', { conversationId, title })}
          style={{ marginRight: 14 }}
        >
          <Text style={{ fontSize: 16, color: C.accent }}>👥</Text>
        </TouchableOpacity>
      ) : convType === 'device' ? (
        <Text style={{ marginRight: 14, fontSize: 18 }}>⚡</Text>
      ) : null,
    });
    loadMessages(true);
  }, [conversationId]);

  // Bi xoa khoi nhom (hoac roi nhom tu thiet bi khac) khi dang mo -> quay ve danh sach
  const { socket } = useSocket();
  useEffect(() => {
    if (!socket) return;
    const onRemoved = ({ conversationId: id, reason }) => {
      if (String(id) !== String(conversationId)) return;
      if (reason === 'kicked') Alert.alert('Thông báo', 'Bạn đã bị xóa khỏi cuộc trò chuyện này.');
      navigation.popToTop();
    };
    socket.on('conversation_removed', onRemoved);
    return () => socket.off('conversation_removed', onRemoved);
  }, [socket, conversationId]);

  const handleSend = () => {
    if (!inputValue.trim()) return;
    sendMessage(inputValue);
    setInputValue('');
    stopTyping();
  };

  const handleChangeText = (text) => {
    setInputValue(text);
    emitTyping();
  };

  // ── Emoji ──
  const toggleEmoji = () => {
    if (!showEmoji) Keyboard.dismiss();
    setShowEmoji((v) => !v);
  };
  const insertEmoji = (emoji) => setInputValue((prev) => prev + emoji);

  // ── Gui file / anh ──
  const uploadAndSend = async ({ uri, name, type, size }) => {
    if (size && size > MAX_FILE_BYTES) {
      Alert.alert('Tệp quá lớn', 'Giới hạn mỗi tệp là 15 MB.');
      return;
    }
    setUploading(true);
    try {
      // React Native cho phep append object {uri, name, type} vao FormData
      const { data } = await messageApi.upload({ uri, name, type });
      sendMessage({
        content: '',
        attachments: [{
          url: data.url, fileType: data.fileType,
          fileName: data.fileName, fileSize: data.fileSize,
        }],
      });
    } catch (err) {
      Alert.alert('Lỗi gửi tệp', err.response?.data?.message || err.message);
    } finally {
      setUploading(false);
    }
  };

  const pickImage = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cần quyền truy cập', 'Hãy cho phép truy cập ảnh trong cài đặt.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
      });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      const ext = (a.mimeType || 'image/jpeg').split('/')[1] || 'jpg';
      await uploadAndSend({
        uri: a.uri,
        name: a.fileName || `image_${Date.now()}.${ext}`,
        type: a.mimeType || 'image/jpeg',
        size: a.fileSize,
      });
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    }
  };

  const pickDocument = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      await uploadAndSend({
        uri: a.uri,
        name: a.name || `file_${Date.now()}`,
        type: a.mimeType || 'application/octet-stream',
        size: a.size,
      });
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    }
  };

  const handleAttach = () => {
    setShowEmoji(false);
    Alert.alert('Đính kèm', 'Chọn loại tệp muốn gửi', [
      { text: '🖼 Ảnh', onPress: pickImage },
      { text: '📄 Tệp', onPress: pickDocument },
      { text: 'Huỷ', style: 'cancel' },
    ]);
  };

  const onLongPress = (msg) => {
    const isMine = String(msg.senderId?._id || msg.senderId) === me._id;
    if (!isMine || msg.isRecalled) return;
    Alert.alert('Tuỳ chọn', '', [
      { text: '↩ Thu hồi', onPress: () => recallMessage(msg._id) },
      { text: '🗑 Xoá (phía mình)', onPress: () => deleteMessage(msg._id) },
      { text: 'Huỷ', style: 'cancel' },
    ]);
  };

  const renderItem = ({ item, index }) => {
    const prevMsg = messages[index - 1];
    const isMine = String(item.senderId?._id || item.senderId) === me._id;
    const isSameSender = prevMsg &&
      (prevMsg.senderId?._id || prevMsg.senderId) === (item.senderId?._id || item.senderId);
    return (
      <MessageBubble
        message={item} isMine={isMine}
        isSameSender={isSameSender} onLongPress={onLongPress}
      />
    );
  };

  return (
    <KeyboardAvoidingView
      style={s.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      {hasMore && (
        <TouchableOpacity style={s.loadOlderBtn} onPress={loadOlder} disabled={loadingOlder}>
          {loadingOlder
            ? <ActivityIndicator color={C.accent} size="small" />
            : <Text style={s.loadOlderText}>↑ Tin nhắn cũ hơn</Text>
          }
        </TouchableOpacity>
      )}

      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item._id}
        renderItem={renderItem}
        contentContainerStyle={s.list}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
      />

      <TypingIndicator text={typingText} />

      <View style={s.inputArea}>
        <TouchableOpacity style={[s.iconBtn, showEmoji && s.iconBtnActive]} onPress={toggleEmoji}>
          <Text style={s.iconText}>😊</Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.iconBtn} onPress={handleAttach} disabled={uploading}>
          {uploading
            ? <ActivityIndicator size="small" color={C.accent} />
            : <Text style={s.iconText}>📎</Text>}
        </TouchableOpacity>

        <View style={s.inputWrap}>
          <TextInput
            style={s.input}
            placeholder="Nhập tin nhắn..."
            placeholderTextColor={C.dim}
            value={inputValue}
            onChangeText={handleChangeText}
            onFocus={() => setShowEmoji(false)}
            onSubmitEditing={handleSend}
            returnKeyType="send"
            blurOnSubmit={false}
            multiline
            scrollEnabled
          />
        </View>
        <TouchableOpacity
          style={[s.sendBtn, !inputValue.trim() && s.sendBtnDisabled]}
          onPress={handleSend}
          disabled={!inputValue.trim()}
        >
          <Icon name="send" size={16} color={inputValue.trim() ? C.white : C.dim} />
        </TouchableOpacity>
      </View>

      <EmojiPicker visible={showEmoji} onSelect={insertEmoji} />
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  list: { paddingHorizontal: 12, paddingVertical: 10 },
  loadOlderBtn: {
    alignItems: 'center', padding: 10,
    borderBottomWidth: 1, borderBottomColor: C.border, backgroundColor: C.panel,
  },
  loadOlderText: { fontSize: FONT.sm, color: C.accent, fontWeight: '500' },
  inputArea: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 6,
    padding: 10, backgroundColor: C.panel, borderTopWidth: 1, borderTopColor: C.border,
  },
  iconBtn: {
    width: 38, height: 42, borderRadius: RADIUS.sm,
    justifyContent: 'center', alignItems: 'center',
  },
  iconBtnActive: { backgroundColor: C.panel2 },
  iconText: { fontSize: 22 },
  inputWrap: {
    flex: 1, backgroundColor: C.panel2,
    borderWidth: 1, borderColor: C.border,
    borderRadius: RADIUS.full, paddingHorizontal: 14, paddingVertical: 8, maxHeight: 120,
  },
  input: { fontSize: FONT.base, color: C.text, minHeight: 22, maxHeight: 100 },
  sendBtn: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: C.accent, justifyContent: 'center', alignItems: 'center', ...SHADOW.sm,
  },
  sendBtnDisabled: { backgroundColor: C.panel2 },
});