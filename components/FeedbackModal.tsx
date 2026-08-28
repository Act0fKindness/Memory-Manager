import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import { apiRequest } from "@/lib/query-client";

type FeedbackCategory = "issue" | "feedback";

interface FeedbackModalProps {
  visible: boolean;
  onClose: () => void;
}

interface FeedbackEntry {
  id: string;
  category: FeedbackCategory;
  message: string;
  createdAt: string;
}

export default function FeedbackModal({ visible, onClose }: FeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>("feedback");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [showInbox, setShowInbox] = useState(false);

  const resetForm = () => {
    setCategory("feedback");
    setMessage("");
    setSubmitting(false);
    setSubmitted(false);
    setSubmitError("");
  };

  const handleClose = () => {
    setShowInbox(false);
    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    const trimmedMessage = message.trim();
    if (!trimmedMessage || submitting) return;

    setSubmitting(true);
    setSubmitError("");
    try {
      await apiRequest("POST", "/api/feedback", {
        category,
        message: trimmedMessage,
      });
      setSubmitted(true);
      setMessage("");
    } catch {
      setSubmitError("Your response could not be sent. Please check your connection and try again.");
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.backdrop} onPress={handleClose} />
        <View style={styles.modalCard}>
          {showInbox ? (
            <FeedbackInbox onBack={() => setShowInbox(false)} />
          ) : submitted ? (
            <View style={styles.successState}>
              <View style={styles.successIcon}>
                <Ionicons name="checkmark" size={28} color={Colors.white} />
              </View>
              <Text style={styles.title}>Thank you</Text>
              <Text style={styles.bodyText}>Your response has been sent.</Text>
              <Pressable style={styles.primaryButton} onPress={handleClose}>
                <Text style={styles.primaryButtonText}>Done</Text>
              </Pressable>
            </View>
          ) : (
            <>
              <View style={styles.header}>
                <View>
                  <Text style={styles.title}>Share your thoughts</Text>
                  <Text style={styles.subtitle}>Help us make Storage Cleaner better.</Text>
                </View>
                <Pressable
                  onPress={handleClose}
                  style={styles.closeButton}
                  accessibilityRole="button"
                  accessibilityLabel="Close feedback"
                  hitSlop={8}
                >
                  <Ionicons name="close" size={22} color={Colors.background} />
                </Pressable>
              </View>

              <Text style={styles.fieldLabel}>What would you like to send?</Text>
              <View style={styles.categoryRow}>
                <CategoryButton
                  label="Report an issue"
                  icon="warning-outline"
                  selected={category === "issue"}
                  onPress={() => setCategory("issue")}
                />
                <CategoryButton
                  label="Send feedback"
                  icon="chatbubble-ellipses-outline"
                  selected={category === "feedback"}
                  onPress={() => setCategory("feedback")}
                />
              </View>

              <Text style={styles.fieldLabel}>Your message</Text>
              <TextInput
                value={message}
                onChangeText={setMessage}
                placeholder={category === "issue" ? "Tell us what went wrong..." : "Tell us what you think..."}
                placeholderTextColor="#8B9DC3"
                multiline
                maxLength={2000}
                textAlignVertical="top"
                style={styles.input}
                accessibilityLabel="Feedback message"
              />
              <Text style={styles.characterCount}>{message.length}/2000</Text>

              {submitError ? (
                <View style={styles.errorMessage}>
                  <Ionicons name="alert-circle-outline" size={16} color={Colors.danger} />
                  <Text style={styles.errorMessageText}>{submitError}</Text>
                </View>
              ) : null}

              <Pressable
                style={[styles.primaryButton, (!message.trim() || submitting) && styles.disabledButton]}
                onPress={handleSubmit}
                disabled={!message.trim() || submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <>
                    <Ionicons name="paper-plane-outline" size={17} color={Colors.white} />
                    <Text style={styles.primaryButtonText}>Submit</Text>
                  </>
                )}
              </Pressable>

              <Pressable style={styles.inboxLink} onPress={() => setShowInbox(true)}>
                <Ionicons name="list-outline" size={15} color={Colors.primaryDark} />
                <Text style={styles.inboxLinkText}>Review responses</Text>
              </Pressable>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function CategoryButton({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.categoryButton, selected && styles.categoryButtonSelected]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <Ionicons name={icon} size={17} color={selected ? Colors.primaryDark : "#52637F"} />
      <Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function FeedbackInbox({ onBack }: { onBack: () => void }) {
  const [entries, setEntries] = useState<FeedbackEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    apiRequest("GET", "/api/feedback")
      .then((response) => response.json())
      .then((data: { feedback?: FeedbackEntry[] }) => {
        if (active) setEntries(data.feedback ?? []);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <View style={styles.header}>
        <View style={styles.inboxTitleRow}>
          <Pressable onPress={onBack} style={styles.backButton} hitSlop={8}>
            <Ionicons name="arrow-back" size={20} color={Colors.background} />
          </Pressable>
          <View>
            <Text style={styles.title}>Feedback responses</Text>
            <Text style={styles.subtitle}>Newest responses first</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.inboxState}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.bodyText}>Loading responses...</Text>
        </View>
      ) : error ? (
        <View style={styles.inboxState}>
          <Ionicons name="cloud-offline-outline" size={30} color={Colors.accent} />
          <Text style={styles.bodyText}>Could not load responses.</Text>
          <Text style={styles.inboxHint}>Please try again later.</Text>
        </View>
      ) : entries.length === 0 ? (
        <View style={styles.inboxState}>
          <Ionicons name="chatbubbles-outline" size={30} color={Colors.primary} />
          <Text style={styles.bodyText}>No responses yet.</Text>
          <Text style={styles.inboxHint}>Submitted feedback will appear here.</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.inboxList}
          contentContainerStyle={styles.inboxListContent}
          showsVerticalScrollIndicator={false}
        >
          {entries.map((entry) => (
            <View key={entry.id} style={styles.responseCard}>
              <View style={styles.responseHeader}>
                <View style={styles.responseType}>
                  <Ionicons
                    name={entry.category === "issue" ? "warning-outline" : "chatbubble-ellipses-outline"}
                    size={15}
                    color={entry.category === "issue" ? Colors.accent : Colors.primaryDark}
                  />
                  <Text style={styles.responseTypeText}>
                    {entry.category === "issue" ? "Report an issue" : "Send feedback"}
                  </Text>
                </View>
                <Text style={styles.responseDate}>{formatResponseDate(entry.createdAt)}</Text>
              </View>
              <Text style={styles.responseMessage}>{entry.message}</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </>
  );
}

function formatResponseDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(11, 20, 38, 0.62)",
  },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 28,
    maxHeight: "88%",
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  inboxTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backButton: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  closeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#EDF2F7",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: "Inter_700Bold",
    fontSize: 21,
    color: Colors.background,
  },
  subtitle: {
    fontFamily: "Inter_400Regular",
    fontSize: 13,
    color: "#52637F",
    marginTop: 4,
  },
  fieldLabel: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    color: Colors.background,
    marginBottom: 8,
  },
  categoryRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 18,
  },
  categoryButton: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: "#DCE4EE",
    borderRadius: 12,
    backgroundColor: "#F7F9FC",
  },
  categoryButtonSelected: {
    backgroundColor: "rgba(0, 201, 167, 0.12)",
    borderColor: Colors.primary,
  },
  categoryText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#52637F",
  },
  categoryTextSelected: {
    color: Colors.primaryDark,
  },
  input: {
    minHeight: 132,
    borderWidth: 1,
    borderColor: "#DCE4EE",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: "Inter_400Regular",
    fontSize: 15,
    lineHeight: 21,
    color: Colors.background,
    backgroundColor: "#F7F9FC",
  },
  characterCount: {
    alignSelf: "flex-end",
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "#8B9DC3",
    marginTop: 5,
    marginBottom: 12,
  },
  errorMessage: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "rgba(255, 71, 87, 0.08)",
    marginBottom: 12,
  },
  errorMessageText: {
    flex: 1,
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    lineHeight: 17,
    color: "#9A2835",
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: Colors.primaryDark,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  disabledButton: {
    opacity: 0.45,
  },
  primaryButtonText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
    color: Colors.white,
  },
  inboxLink: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingTop: 16,
    paddingBottom: 2,
  },
  inboxLinkText: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: Colors.primaryDark,
  },
  successState: {
    alignItems: "center",
    paddingVertical: 24,
  },
  successIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  bodyText: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 21,
    color: "#52637F",
    textAlign: "center",
    marginTop: 5,
  },
  inboxState: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 180,
    paddingVertical: 20,
  },
  inboxHint: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "#8B9DC3",
    textAlign: "center",
    marginTop: 4,
  },
  inboxList: {
    maxHeight: 440,
  },
  inboxListContent: {
    gap: 10,
    paddingBottom: 4,
  },
  responseCard: {
    borderWidth: 1,
    borderColor: "#DCE4EE",
    borderRadius: 14,
    padding: 13,
    backgroundColor: "#F7F9FC",
  },
  responseHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    marginBottom: 9,
  },
  responseType: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
  },
  responseTypeText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    color: Colors.background,
  },
  responseDate: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: "#8B9DC3",
  },
  responseMessage: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    lineHeight: 20,
    color: "#35445F",
  },
});