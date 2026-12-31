import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, PanResponder, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { showErrorMessage } from "../../../utils/errorMessageBus";
import { getResumeById, saveResume } from "../../../utils/resumeStorage";
import { DEFAULT_RESUME_SECTION_ORDER, getResumeEntryGroups } from "../../../utils/resumeFormatting";

const T = {
  ink: "#141821",
  caps: "#9AA0AC",
  border: "#EAEBED",
  green: "#58CC02",
};

const SECTION_LABELS = {
  header: "Name and contact details",
  summary: "Professional summary",
  education: "Education",
  experience: "Experience",
  projects: "Projects",
  skills: "Skills",
};

const ROW_HEIGHT = 72;

const DraggableRow = ({ label, index, itemCount, active, indent = false, onMove, onDrop }) => {
  const callbacks = useRef({ index, itemCount, onMove, onDrop });
  callbacks.current = { index, itemCount, onMove, onDrop };
  const drag = useRef({ startIndex: index, lastIndex: index });

  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 5,
    onMoveShouldSetPanResponderCapture: (_, gesture) => Math.abs(gesture.dy) > 5,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      drag.current = { startIndex: callbacks.current.index, lastIndex: callbacks.current.index };
    },
    onPanResponderMove: (_, gesture) => {
      const current = callbacks.current;
      const targetIndex = Math.max(
        0,
        Math.min(current.itemCount - 1, drag.current.startIndex + Math.round(gesture.dy / ROW_HEIGHT))
      );
      if (targetIndex !== drag.current.lastIndex) {
        current.onMove(drag.current.lastIndex, targetIndex);
        drag.current.lastIndex = targetIndex;
      }
    },
    onPanResponderRelease: () => callbacks.current.onDrop(),
    onPanResponderTerminate: () => callbacks.current.onDrop(),
  }), []);

  return (
    <View
      {...panResponder.panHandlers}
      style={{
        height: 64,
        marginBottom: 8,
        marginLeft: indent ? 22 : 0,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        borderRadius: 14,
        borderWidth: 1,
        borderColor: active ? T.green : T.border,
        backgroundColor: active ? "#EEFCE2" : "#FFFFFF",
      }}
    >
      <MaterialIcons name="drag-indicator" size={22} color={T.caps} />
      <Text style={{ marginLeft: 8, flex: 1, fontSize: 14, fontWeight: "700", color: T.ink }}>
        {label}
      </Text>
      <Text style={{ fontSize: 12, color: T.caps }}>{index + 1}</Text>
    </View>
  );
};

export default function CustomizeResumeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { resumeId } = useLocalSearchParams();
  const resolvedResumeId = Array.isArray(resumeId) ? resumeId[0] : resumeId;
  const [resume, setResume] = useState(null);
  const resumeRef = useRef(null);
  const orderRef = useRef(DEFAULT_RESUME_SECTION_ORDER);
  const entryOrderRef = useRef({});
  const saveQueue = useRef(Promise.resolve());
  const pendingSaves = useRef(0);
  const [sectionOrder, setSectionOrder] = useState(DEFAULT_RESUME_SECTION_ORDER);
  const [entryOrder, setEntryOrder] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draggingSection, setDraggingSection] = useState(null);

  useEffect(() => {
    let active = true;
    const loadResume = async () => {
      try {
        if (!resolvedResumeId) throw new Error("Resume id is missing");
        const stored = await getResumeById(resolvedResumeId);
        if (!stored) throw new Error("Resume not found on this device");
        if (!active) return;
        const savedOrder = stored.formatting?.sectionOrder;
        const normalizedOrder = [...new Set([
          ...(Array.isArray(savedOrder) ? savedOrder : []),
          ...DEFAULT_RESUME_SECTION_ORDER,
        ])].filter((key) => DEFAULT_RESUME_SECTION_ORDER.includes(key));
        const entryGroups = getResumeEntryGroups(stored);
        const savedEntryOrder = stored.formatting?.entryOrder || {};
        const normalizedEntryOrder = Object.fromEntries(
          Object.entries(entryGroups).map(([groupKey, entries]) => {
            const availableKeys = entries.map((entry) => entry.key);
            const savedKeys = Array.isArray(savedEntryOrder[groupKey]) ? savedEntryOrder[groupKey] : [];
            return [groupKey, [...new Set([...savedKeys, ...availableKeys])]
              .filter((key) => availableKeys.includes(key))];
          })
        );
        resumeRef.current = stored;
        orderRef.current = normalizedOrder;
        entryOrderRef.current = normalizedEntryOrder;
        setResume(stored);
        setSectionOrder(normalizedOrder);
        setEntryOrder(normalizedEntryOrder);
      } catch (error) {
        if (active) showErrorMessage("Could not customize resume", error?.message || "Resume could not be loaded");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadResume();
    return () => {
      active = false;
    };
  }, [resolvedResumeId]);

  const entryGroups = useMemo(() => getResumeEntryGroups(resume), [resume]);

  const persistFormatting = useCallback((formattingChanges) => {
    const current = resumeRef.current;
    if (!current) return;
    const next = {
      ...current,
      formatting: {
        ...(current.formatting || {}),
        ...formattingChanges,
      },
    };
    resumeRef.current = next;
    setResume(next);
    pendingSaves.current += 1;
    setSaving(true);
    saveQueue.current = saveQueue.current
      .then(() => saveResume(next))
      .catch((error) => {
        showErrorMessage("Could not save formatting", error?.message || "Please try again");
      })
      .finally(() => {
        pendingSaves.current -= 1;
        setSaving(pendingSaves.current > 0);
      });
  }, []);

  const moveSection = useCallback((from, to) => {
    const current = orderRef.current;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    orderRef.current = next;
    setSectionOrder(next);
    setDraggingSection(moved);
  }, []);

  const saveSectionOrder = () => {
    setDraggingSection(null);
    persistFormatting({ sectionOrder: orderRef.current });
  };

  const moveEntry = useCallback((groupKey, from, to) => {
    const currentEntries = entryOrderRef.current[groupKey] || [];
    const nextEntries = [...currentEntries];
    const [moved] = nextEntries.splice(from, 1);
    nextEntries.splice(to, 0, moved);
    const nextOrder = { ...entryOrderRef.current, [groupKey]: nextEntries };
    entryOrderRef.current = nextOrder;
    setEntryOrder(nextOrder);
    setDraggingSection(`${groupKey}:${moved}`);
  }, []);

  const saveEntryOrder = () => {
    setDraggingSection(null);
    persistFormatting({ entryOrder: entryOrderRef.current });
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      <View style={{
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 20,
        paddingTop: Math.max(insets.top + 10, 52),
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderColor: T.border,
      }}>
        <TouchableOpacity disabled={saving} onPress={() => router.back()} style={{ padding: 4, opacity: saving ? 0.5 : 1 }}>
          <MaterialIcons name="arrow-back" size={24} color={T.caps} />
        </TouchableOpacity>
        <Text style={{ marginLeft: 14, flex: 1, fontSize: 20, fontWeight: "800", color: T.ink }}>Reorder Resume</Text>
        {saving ? <ActivityIndicator size="small" color={T.green} /> : null}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={T.green} style={{ marginTop: 40 }} />
      ) : resume ? (
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 48 }}>
          <Text style={{ marginBottom: 8, fontSize: 16, fontWeight: "800", color: T.ink }}>Reorder sections and entries</Text>
          <Text style={{ marginBottom: 14, fontSize: 13, lineHeight: 19, color: T.caps }}>
            Drag a row to change its place. Related fields inside each section stay together.
          </Text>
          {sectionOrder.map((sectionKey, index) => (
            <View key={sectionKey}>
              <DraggableRow
                label={SECTION_LABELS[sectionKey]}
                index={index}
                itemCount={sectionOrder.length}
                active={draggingSection === sectionKey}
                onMove={moveSection}
                onDrop={saveSectionOrder}
              />
              {(entryOrder[sectionKey] || []).map((key, entryIndex) => {
                const entry = entryGroups[sectionKey]?.find((item) => item.key === key);
                if (!entry) return null;
                const rowKey = `${sectionKey}:${key}`;
                return (
                  <DraggableRow
                    key={rowKey}
                    label={entry.label}
                    index={entryIndex}
                    itemCount={entryOrder[sectionKey].length}
                    active={draggingSection === rowKey}
                    indent
                    onMove={(from, to) => moveEntry(sectionKey, from, to)}
                    onDrop={saveEntryOrder}
                  />
                );
              })}
            </View>
          ))}

          <TouchableOpacity
            activeOpacity={0.9}
            disabled={saving}
            onPress={() => router.back()}
            style={{ marginTop: 22, alignItems: "center", borderRadius: 16, backgroundColor: T.green, paddingVertical: 15, opacity: saving ? 0.5 : 1 }}
          >
            <Text style={{ fontSize: 15, fontWeight: "800", color: "#FFFFFF" }}>DONE</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : null}
    </View>
  );
}
