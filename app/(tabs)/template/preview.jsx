import { MaterialIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import SnapResumeLoader from "../../../components/screen/SnapResumeLoader";
import { showErrorMessage } from "../../../utils/errorMessageBus";
import { getResumeById } from "../../../utils/resumeStorage";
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
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const loadPreview = async () => {
      try {
        const resume = await getResumeById(resolvedResumeId);
        if (!isMounted) return;
        setWebHtml(buildResumePreviewHtml(resume));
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
    };
  }, [resolvedResumeId]);

  const handleDownload = async () => {
    if (!resolvedResumeId || downloading) return;
    setDownloading(true);

    try {
      if (!webHtml) throw new Error("Resume preview is not ready");

      if (Platform.OS === "web") {
        const printWindow = window.open("", "_blank");
        if (!printWindow) throw new Error("Allow pop-ups to print or save this resume");
        printWindow.document.write(webHtml);
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
        return;
      }

      const { uri } = await Print.printToFileAsync({ html: webHtml });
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

        <TouchableOpacity activeOpacity={0.7} onPress={handleShare}>
          <Text style={{ fontSize: 14, fontWeight: "900", letterSpacing: 0.8, color: T.blue }}>
            SHARE
          </Text>
        </TouchableOpacity>
      </View>

      {/* Main Canvas Area */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 140, backgroundColor: T.canvasBg, minHeight: "100%" }}>
        {/* Floating White Paper Stage */}
        <View
          style={{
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
        >
          {Platform.OS === "web" ? (
            <iframe
              title={title || "Resume Preview"}
              srcDoc={webHtml || ""}
              style={{ border: "none", width: "100%", height: "100%" }}
            />
          ) : (
            <WebView
              source={{ html: webHtml || "" }}
              originWhitelist={["*"]}
              startInLoadingState
              renderLoading={() => <SnapResumeLoader />}
              javaScriptEnabled
              scalePageToFit
              style={{ flex: 1 }}
              onError={(syntheticEvent) => {
                const { nativeEvent } = syntheticEvent;
                showErrorMessage("Preview Error", "Failed to render preview: " + (nativeEvent?.description || "Unknown error"));
              }}
            />
          )}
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