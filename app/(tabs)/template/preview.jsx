import { MaterialIcons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import SnapResumeLoader from "../../../components/screen/SnapResumeLoader";
import ResumeTextInput from "../../../components/ResumeTextInput";
import { showErrorMessage } from "../../../utils/errorMessageBus";
import { getResumeById, updateResumeFormatting } from "../../../utils/resumeStorage";
import { buildResumePreviewHtml } from "../../../utils/resumePreview";

const T = {
  ink: "#141821",
  fieldBorder: "#EAEBED",
  caps: "#9AA0AC",
  blue: "#1CB0F6",
  green: "#58CC02",
  greenPressed: "#46A302",
  greenBg: "#EBF8E1",
  greenBorder: "#B7E793",
  canvasBg: "#F0F0FA",
};

export default function ResumePreviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { resumeId, name } = useLocalSearchParams();

  const resolvedResumeId = Array.isArray(resumeId) ? resumeId[0] : resumeId;
  const title = Array.isArray(name) ? name[0] : name;

  const [webHtml, setWebHtml] = useState(null);
  const [resumeData, setResumeData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [selectedFieldKey, setSelectedFieldKey] = useState(null);
  const [selectedFieldAnchor, setSelectedFieldAnchor] = useState(null);
  const [selectedFieldStyle, setSelectedFieldStyle] = useState(null);
  const [previewLayout, setPreviewLayout] = useState({ width: 0, height: 0 });
  const iframeRef = useRef(null);
  const webViewRef = useRef(null);
  const resumeRef = useRef(null);
  const pendingFormattingRef = useRef(null);
  const formattingSaveTimerRef = useRef(null);
  const flushFormattingRef = useRef(null);

  const applyFieldStyleToPreview = useCallback((fieldKey, fieldStyle) => {
    if (Platform.OS === "web") {
      iframeRef.current?.contentWindow?.updateResumeFieldStyle?.(fieldKey, fieldStyle);
      return;
    }

    webViewRef.current?.injectJavaScript(
      `if(window.updateResumeFieldStyle){window.updateResumeFieldStyle(${JSON.stringify(fieldKey)},${JSON.stringify(fieldStyle)});}true;`
    );
  }, []);

  const persistPendingFormatting = useCallback(async () => {
    if (formattingSaveTimerRef.current) {
      clearTimeout(formattingSaveTimerRef.current);
      formattingSaveTimerRef.current = null;
    }
    const formatting = pendingFormattingRef.current;
    if (!formatting || !resolvedResumeId) return;
    pendingFormattingRef.current = null;

    try {
      await updateResumeFormatting(resolvedResumeId, formatting);
    } catch (error) {
      showErrorMessage("Error", error?.message || "Unable to save resume formatting");
    }
  }, [resolvedResumeId]);
  flushFormattingRef.current = persistPendingFormatting;

  const handlePreviewFormattingChange = useCallback((fieldKey, fieldStyle) => {
    const currentResume = resumeRef.current;
    if (!currentResume) return;

    const formatting = {
      ...currentResume.formatting,
      fields: {
        ...currentResume.formatting?.fields,
        [fieldKey]: fieldStyle,
      },
    };
    const updatedResume = { ...currentResume, formatting };
    resumeRef.current = updatedResume;
    setResumeData(updatedResume);
    setSelectedFieldStyle((currentStyle) => ({ ...currentStyle, ...fieldStyle }));
    pendingFormattingRef.current = formatting;
    applyFieldStyleToPreview(fieldKey, fieldStyle);

    if (formattingSaveTimerRef.current) clearTimeout(formattingSaveTimerRef.current);
    formattingSaveTimerRef.current = setTimeout(() => {
      persistPendingFormatting();
    }, 500);
  }, [applyFieldStyleToPreview, persistPendingFormatting]);

  const handlePreviewMessage = useCallback((event) => {
    const rawMessage = event?.nativeEvent?.data ?? event?.data;
    if (typeof rawMessage !== "string") return;
    let message;
    try {
      message = JSON.parse(rawMessage);
    } catch {
      return;
    }
    if (message?.type !== "resume-field-selected" || typeof message.key !== "string") return;
    setSelectedFieldKey(message.key);
    setSelectedFieldAnchor({
      x: Number(message.x) || 0,
      y: Number(message.y) || 0,
      width: Number(message.width) || 0,
      height: Number(message.height) || 0,
      viewportWidth: Number(message.viewportWidth) || 0,
      viewportHeight: Number(message.viewportHeight) || 0,
    });
    const fontSize = Number(message.fontSize);
    setSelectedFieldStyle({
      fontSize: Number.isFinite(fontSize) && fontSize >= 8 && fontSize <= 48 ? fontSize : 11,
      color: typeof message.color === "string" && /^#[0-9a-f]{6}$/i.test(message.color)
        ? message.color
        : "#141821",
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") return undefined;
    const receiveMessage = (event) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      handlePreviewMessage({ data: event.data });
    };
    window.addEventListener("message", receiveMessage);
    return () => window.removeEventListener("message", receiveMessage);
  }, [handlePreviewMessage]);

  useFocusEffect(useCallback(() => {
    let isMounted = true;

    const loadPreview = async () => {
      try {
        setSelectedFieldKey(null);
        setSelectedFieldAnchor(null);
        setSelectedFieldStyle(null);
        const resume = await getResumeById(resolvedResumeId);
        if (!isMounted) return;
        resumeRef.current = resume;
        setResumeData(resume);
        setWebHtml(buildResumePreviewHtml(resume, { interactive: true }));
      } catch (error) {
        if (!isMounted) return;
        setLoadError(error?.message || "Could not load this resume from device storage");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadPreview();

    return () => {
      isMounted = false;
      flushFormattingRef.current?.();
    };
  }, [resolvedResumeId]));

  const webViewSource = useMemo(() => ({ html: webHtml || "" }), [webHtml]);
  const popupWidth = 136;
  const popupHeight = 40;
  const scaleX = selectedFieldAnchor?.viewportWidth
    ? previewLayout.width / selectedFieldAnchor.viewportWidth
    : 1;
  const scaleY = selectedFieldAnchor?.viewportHeight
    ? previewLayout.height / selectedFieldAnchor.viewportHeight
    : 1;
  const selectedX = selectedFieldAnchor
    ? (selectedFieldAnchor.x + selectedFieldAnchor.width / 2) * scaleX - popupWidth / 2
    : 0;
  const selectedY = selectedFieldAnchor
    ? (selectedFieldAnchor.y + selectedFieldAnchor.height) * scaleY + 6
    : 0;
  const popupLeft = Math.max(8, Math.min(selectedX, previewLayout.width - popupWidth - 8));
  const popupTop = selectedY + popupHeight <= previewLayout.height - 8
    ? Math.max(8, selectedY)
    : Math.max(8, selectedFieldAnchor ? selectedFieldAnchor.y * scaleY - popupHeight - 6 : 8);

  const handleDownload = async () => {
    if (!resolvedResumeId || downloading) return;
    setDownloading(true);

    try {
      await persistPendingFormatting();
      const printableHtml = buildResumePreviewHtml(resumeRef.current);

      if (Platform.OS === "web") {
        const printWindow = window.open("", "_blank");
        if (!printWindow) throw new Error("Allow pop-ups to print or save this resume");
        printWindow.document.write(printableHtml);
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
        return;
      }

      const { uri } = await Print.printToFileAsync({ html: printableHtml });
      if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is not available on this device");
      await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Export resume" });
    } catch (error) {
      showErrorMessage("Error", error?.message || "Unable to download PDF");
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = () => {
    handleDownload();
  };

  if (loadError) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", padding: 20 }}>
        <MaterialIcons name="error-outline" size={48} color="#FF4B4B" />
        <Text style={{ fontSize: 18, fontWeight: "800", color: T.ink, marginTop: 12, textAlign: "center" }}>
          {loadError}
        </Text>
        <Text style={{ fontSize: 12, fontWeight: "600", color: T.caps, marginTop: 4, marginBottom: 20, textAlign: "center" }}>
          Please return to your resume and try again.
        </Text>
        <TouchableOpacity activeOpacity={0.85} onPress={() => router.back()} style={{ borderRadius: 16, backgroundColor: T.ink, paddingHorizontal: 24, paddingVertical: 12 }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: "#FFFFFF" }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (loading || !webHtml) {
    return (
      <SnapResumeLoader
        messages={[
          "Loading your resume preview...",
          "Applying final visual formatting...",
          "Preparing readable print layout...",
          "Almost ready to review!",
        ]}
      />
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      {/* Top Header */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: 20,
          paddingTop: Math.max(insets.top + 12, 52),
          paddingBottom: 16,
          borderBottomWidth: 1,
          borderBottomColor: T.fieldBorder,
          backgroundColor: "#FFFFFF",
        }}
      >
        <TouchableOpacity activeOpacity={0.7} onPress={() => router.back()} style={{ padding: 4 }}>
          <MaterialIcons name="arrow-back" size={24} color={T.caps} />
        </TouchableOpacity>

        <Text style={{ fontSize: 20, fontWeight: "900", color: T.ink }}>
          {title ? title : "Final Preview"}
        </Text>

        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => router.push({ pathname: "/template/customize", params: { resumeId: String(resolvedResumeId) } })}
        >
          <Text style={{ fontSize: 12, fontWeight: "900", letterSpacing: 0.6, color: T.green }}>
            REORDER
          </Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.7} onPress={handleShare}>
          <Text style={{ fontSize: 14, fontWeight: "900", letterSpacing: 0.8, color: T.blue }}>
            SHARE
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Canvas Area */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 140, backgroundColor: T.canvasBg, minHeight: "100%" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12, borderRadius: 12, backgroundColor: "#EFF6FF", paddingHorizontal: 12, paddingVertical: 10 }}>
          <MaterialIcons name="touch-app" size={18} color="#3B82F6" />
          <Text style={{ flex: 1, fontSize: 12, fontWeight: "700", color: "#1E40AF" }}>
            Tap any line in your resume to change its font size or color.
          </Text>
        </View>

        {/* Floating White Paper Stage */}
        <View
          style={{
            position: "relative",
            borderRadius: 20,
            backgroundColor: "#FFFFFF",
            overflow: "hidden",
            height: 520,
            shadowColor: "#000000",
            shadowOpacity: 0.08,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 4 },
            elevation: 3,
            marginBottom: 20,
          }}
          onLayout={({ nativeEvent }) => setPreviewLayout(nativeEvent.layout)}
        >
          {Platform.OS === "web" ? (
            <iframe
              ref={iframeRef}
              title={title || "Resume Preview"}
              srcDoc={webHtml || ""}
              style={{ border: "none", width: "100%", height: "100%" }}
            />
          ) : (
            <WebView
              source={webViewSource}
              originWhitelist={["*"]}
              startInLoadingState
              renderLoading={() => <SnapResumeLoader />}
              javaScriptEnabled
              scalePageToFit
              style={{ flex: 1 }}
              ref={webViewRef}
              onMessage={handlePreviewMessage}
              onError={(syntheticEvent) => {
                const { nativeEvent } = syntheticEvent;
                showErrorMessage("Preview Error", "Failed to render preview: " + (nativeEvent?.description || "Unknown error"));
              }}
            />
          )}
          {selectedFieldKey && selectedFieldAnchor ? (
            <View
              style={{
                position: "absolute",
                left: popupLeft,
                top: popupTop,
                width: popupWidth,
                height: popupHeight,
                zIndex: 20,
                elevation: 20,
                borderRadius: 10,
                backgroundColor: "#FFFFFF",
                shadowColor: "#000000",
                shadowOpacity: 0.18,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 3 },
              }}
            >
              <ResumeTextInput
                controlsOnly
                formattingKey={selectedFieldKey}
                formatting={resumeData?.formatting?.fields || {}}
                onFormattingChange={handlePreviewFormattingChange}
                onClose={() => {
                  setSelectedFieldKey(null);
                  setSelectedFieldAnchor(null);
                  setSelectedFieldStyle(null);
                }}
                style={{
                  width: popupWidth,
                  height: popupHeight,
                  fontSize: selectedFieldStyle?.fontSize || 11,
                  color: selectedFieldStyle?.color || "#141821",
                }}
              />
            </View>
          ) : null}
        </View>

        {/* Master Rank Banner */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 14,
            borderRadius: 20,
            borderWidth: 1.5,
            borderColor: T.greenBorder,
            backgroundColor: T.greenBg,
            padding: 16,
          }}
        >
          <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: T.green, alignItems: "center", justifyContent: "center" }}>
            <MaterialIcons name="check" size={22} color="#FFFFFF" />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: "800", color: "#2D6800", lineHeight: 18 }}>
              Your resume looks amazing! You've reached Master Rank.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Action 3D Button Container */}
      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: "#FFFFFF",
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 28,
          borderTopWidth: 1,
          borderTopColor: T.fieldBorder,
        }}
      >
        <TouchableOpacity activeOpacity={0.92} onPress={handleDownload} disabled={downloading}>
          <View style={{ borderRadius: 20, paddingBottom: 4, backgroundColor: T.greenPressed }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 20,
                paddingVertical: 16,
                backgroundColor: T.green,
              }}
            >
              <MaterialIcons name="file-download" size={22} color="#FFFFFF" />
              <Text style={{ marginLeft: 8, fontSize: 16, fontWeight: "900", letterSpacing: 0.8, color: "#FFFFFF" }}>
                {downloading ? "DOWNLOADING..." : "DOWNLOAD"}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      </View>
    </View>
  );
}