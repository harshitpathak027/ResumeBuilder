import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import LottieView from "lottie-react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import SnapResumeLoader from "../../../components/screen/SnapResumeLoader";
import BookLoader from "../../../components/screen/BookLoader";
import { showErrorMessage } from "../../../utils/errorMessageBus";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { clearResumeDraft, getResumeDraft, isResumeDraftComplete, saveResumeDraft } from "../../../utils/resumeDraftStorage";
import { getResumeById, saveResume } from "../../../utils/resumeStorage";
import { buildResumePreviewHtml } from "../../../utils/resumePreview";
import { RESUME_TEMPLATES } from "../../../constants/templates";

const T = {
  blue: "#3B82F6",
  blueBg: "#E8F2FF",
  green: "#58CC02",
  greenPressed: "#46A302",
  greenBg: "#EEFCE2",
  orange: "#F5A623",
  orangeBg: "#FFF0D9",
  ink: "#141821",
  fieldBg: "#F8F9FA",
  fieldBorder: "#EAEBED",
  caps: "#9AA0AC",
  red: "#E5484D",
  redBg: "#FDECEC",
  disabledBg: "#E0E2E7",
  disabledBorder: "#C8CBD0",
};

const normalizeTemplateId = (value) => {
  const rawValue = Array.isArray(value) ? value[0] : value;
  if (rawValue === null || rawValue === undefined || String(rawValue).trim() === "") return null;
  const templateId = Number(rawValue);
  return Number.isInteger(templateId) && templateId > 0 ? templateId : null;
};

const TemplateDetail = () => {
  const { id, name, description, templateId: routeTemplateId, resumeId: routeResumeId, draft: draftParam } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const parsedRouteResumeId = Array.isArray(routeResumeId) ? Number(routeResumeId[0]) : Number(routeResumeId);
  const [resumeId, setResumeId] = useState(Number.isFinite(parsedRouteResumeId) && parsedRouteResumeId > 0 ? parsedRouteResumeId : null);
  const [creatingResume, setCreatingResume] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionType, setActionType] = useState(null);
  const [draft, setDraft] = useState(null);
  const progressValue = useRef(new Animated.Value(0)).current;
  const isDraftFlow = String(Array.isArray(draftParam) ? draftParam[0] : draftParam) === "true";
  const cardEntrances = useRef({}).current;
  const cardPressScales = useRef({}).current;
  const templateName = Array.isArray(name) ? name[0] : name;
  const templateDescription = Array.isArray(description) ? description[0] : description;
  const [resumeTitle, setResumeTitle] = useState(templateName ? `${templateName} Resume` : "My Resume");

  const parsedTemplateId = normalizeTemplateId(id) ?? normalizeTemplateId(routeTemplateId);
  const routeTemplate = RESUME_TEMPLATES.find(
    (template) => template.name.toLowerCase() === String(templateName || "").trim().toLowerCase()
  );
  const resolveTemplateId = useCallback((savedDraft) => {
    const titleWithoutResumeSuffix = String(savedDraft?.title || "")
      .trim()
      .replace(/\s+resume$/i, "");
    const titleTemplate = RESUME_TEMPLATES.find(
      (template) => template.name.toLowerCase() === titleWithoutResumeSuffix.toLowerCase()
    );

    return (
      parsedTemplateId
      ?? normalizeTemplateId(savedDraft?.templateId)
      ?? normalizeTemplateId(savedDraft?.template?.id)
      ?? titleTemplate?.id
      ?? routeTemplate?.id
      ?? null
    );
  }, [parsedTemplateId, routeTemplate]);

  const isSectionComplete = (sectionName, currentDraft) => {
    if (sectionName === "personal-information") {
      return Boolean(currentDraft?.personal?.firstName?.trim() && currentDraft?.personal?.lastName?.trim() && currentDraft?.personal?.email?.trim());
    }
    const section = currentDraft?.[sectionName];
    return Array.isArray(section) ? section.length > 0 : Boolean(section);
  };

  useFocusEffect(
    useCallback(() => {
      const loadProgress = async () => {
        try {
          let nextDraft;
          if (isDraftFlow) {
            nextDraft = await getResumeDraft();
            const templateId = resolveTemplateId(nextDraft);
            const selectedTemplate = RESUME_TEMPLATES.find((template) => template.id === templateId);
            if (templateId && (
              normalizeTemplateId(nextDraft.templateId) !== templateId
              || normalizeTemplateId(nextDraft.template?.id) !== templateId
            )) {
              nextDraft = await saveResumeDraft({
                templateId,
                ...(selectedTemplate ? { template: selectedTemplate } : {}),
              });
            }
          } else if (resumeId) {
            nextDraft = await getResumeById(resumeId);
            if (!nextDraft) throw new Error("Resume not found on this device");
            setResumeTitle(nextDraft.title || "My Resume");
          } else {
            return;
          }
          setDraft(nextDraft);
          const completed = ["personal-information", "education", "experience", "skills", "projects"].filter((section) => isSectionComplete(section, nextDraft)).length;
          Animated.timing(progressValue, { toValue: completed / 5, duration: 650, useNativeDriver: false }).start();
        } catch (error) {
          showErrorMessage("Could not load resume progress", error?.message || "Please try again");
        }
      };
      loadProgress();
    }, [isDraftFlow, progressValue, resolveTemplateId, resumeId])
  );

  const handlePreview = async () => {
    setActionType("preview");
    setActionLoading(true);
    try {
      const ensuredResumeId = await ensureResumeId();
      if (!ensuredResumeId) {
        return;
      }

      router.push({
        pathname: Platform.OS === "web" ? "/(tabs)/template/web-preview" : "/(tabs)/template/preview",
        params: { resumeId: String(ensuredResumeId), name: String(templateName || "Preview") },
      });
    } catch (error) {
      showErrorMessage("Error", error?.message || "Unable to load preview");
    } finally {
      setActionLoading(false);
      setActionType(null);
    }
  };

  const handleExportPdf = async () => {
    setActionType("export");
    setActionLoading(true);
    try {
      const ensuredResumeId = await ensureResumeId();
      if (!ensuredResumeId) {
        return;
      }
      const resume = await getResumeById(ensuredResumeId);
      if (!resume) throw new Error("Resume not found on this device");
      const html = buildResumePreviewHtml(resume);
      if (Platform.OS === "web") {
        const printWindow = window.open("", "_blank");
        if (!printWindow) throw new Error("Allow pop-ups to print or save this resume");
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
        return;
      }

      const { uri } = await Print.printToFileAsync({ html });
      if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is not available on this device");
      await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Export resume" });
    } catch (error) {
      console.log("Mobile export error:", error?.message || error);
      showErrorMessage("Error", "Unable to export PDF");
    } finally {
      setActionLoading(false);
      setActionType(null);
    }
  };

  const createResumeRecord = async (title) => {
    setCreatingResume(true);
    try {
      const currentDraft = await getResumeDraft();
      const templateId = resolveTemplateId(currentDraft) ?? normalizeTemplateId(draft?.templateId);
      if (!templateId) throw new Error("The selected template is invalid. Please choose a template again.");
      const createdResumeId = String(Date.now());
      const selectedTemplate = RESUME_TEMPLATES.find((template) => template.id === templateId);
      const resume = {
        ...currentDraft,
        id: createdResumeId,
        title,
        templateId,
        template: selectedTemplate || { id: templateId, name: String(templateName || "Resume") },
      };
      await saveResume(resume);
      setResumeId(Number(createdResumeId));
      setDraft(resume);
      return Number(createdResumeId);
    } catch (e) {
      showErrorMessage("Error", e?.message || "Unable to save resume locally");
      return null;
    } finally {
      setCreatingResume(false);
    }
  };

  const ensureResumeId = async () => {
    if (resumeId) {
      return resumeId;
    }
    if (creatingResume) {
      showErrorMessage("Please wait", "Resume is still being prepared");
      return null;
    }
    return createResumeRecord(resumeTitle.trim() || "My Resume");
  };

  const templateDetailTabs = [
    {
      name: "personal-information",
      label: "Personal Information",
      icon: "person",
      description: "Name, email, phone, address",
    },
    {
      name: "education",
      label: "Education",
      icon: "school",
      description: "Degree, college, graduation year",
    },
    {
      name: "experience",
      label: "Experience",
      icon: "work",
      description: "Job title, company, duration",
    },
    {
      name: "skills",
      label: "Skills",
      icon: "build",
      description: "Technical, soft skills",
    },
    {
      name: "projects",
      label: "Projects",
      icon: "code",
      description: "Project title, tech stack, and impact",
    },
  ];

  const tabPalette = [
    { icon: "#3B82F6", bg: "#E8F2FF" },
    { icon: "#F5A623", bg: "#FFF4E5" },
    { icon: "#58CC02", bg: "#EEFCE2" },
    { icon: "#8B5CF6", bg: "#F3E8FF" },
    { icon: "#EC4899", bg: "#FCE7F3" },
  ];

  useEffect(() => {
    templateDetailTabs.forEach((tab, index) => {
      if (!cardEntrances[tab.name]) {
        cardEntrances[tab.name] = new Animated.Value(0);
        cardPressScales[tab.name] = new Animated.Value(1);
      }

      Animated.spring(cardEntrances[tab.name], {
        toValue: 1,
        delay: index * 90,
        friction: 8,
        tension: 60,
        useNativeDriver: true,
      }).start();
    });
  }, [cardEntrances, cardPressScales]);

  const handleCreateAndContinue = async () => {
    const trimmedTitle = resumeTitle.trim();
    if (!trimmedTitle) {
      showErrorMessage("Missing Fields", "Please fill: Resume Title");
      return;
    }

    try {
      const currentDraft = await getResumeDraft();
      const templateId = resolveTemplateId(currentDraft) ?? normalizeTemplateId(draft?.templateId);
      if (!templateId) {
        showErrorMessage("Choose a template", "Select a resume template before continuing");
        return;
      }

      const selectedTemplate = RESUME_TEMPLATES.find((template) => template.id === templateId);
      await saveResumeDraft({
        title: trimmedTitle,
        templateId,
        ...(selectedTemplate ? { template: selectedTemplate } : {}),
      });
      router.replace({
        pathname: "/template/[id]",
        params: {
          id: String(templateId),
          name: String(templateName || "Resume"),
          description: String(templateDescription || ""),
          draft: "true",
          templateId: String(templateId),
          resumeTitle: trimmedTitle,
        },
      });
    } catch (error) {
      showErrorMessage("Could not save resume draft", error?.message || "Please try again");
    }
  };

  const handleSectionPress = async (tab) => {
    const sectionRoutes = {
      "personal-information": "/template/edit-profile-information",
      experience: "/template/edit-work-experience",
      education: "/template/edit-education",
      skills: "/template/edit-skills",
      projects: "/template/edit-projects",
    };
    if (isDraftFlow) {
      router.push({
        pathname: sectionRoutes[tab.name],
        params: { draft: "true", name: String(tab.label) },
      });
      return;
    }
    const ensuredResumeId = await ensureResumeId();
    router.push({
      pathname: sectionRoutes[tab.name],
      params: { resumeId: String(ensuredResumeId), name: String(tab.label) },
    });
  };

  const handleCreateDraft = async () => {
    const currentDraft = await getResumeDraft();
    if (!isResumeDraftComplete(currentDraft)) {
      showErrorMessage("Complete your resume", "Finish all five sections before creating it");
      return;
    }
    setCreatingResume(true);
    try {
      const templateId = resolveTemplateId(currentDraft) ?? normalizeTemplateId(draft?.templateId);
      if (!templateId) throw new Error("The selected template is invalid. Please choose a template again.");
      const selectedTemplate = RESUME_TEMPLATES.find((template) => template.id === templateId);
      await saveResume({
        ...currentDraft,
        id: String(Date.now()),
        title: currentDraft.title?.trim() || "My Resume",
        templateId,
        template: selectedTemplate || { id: templateId, name: String(templateName || "Resume") },
      });
      await clearResumeDraft();
      router.replace("/");
    } catch (error) {
      showErrorMessage("Could not create resume", error?.message || "Please try again");
    } finally {
      setCreatingResume(false);
    }
  };

  if (!resumeId && creatingResume) {
    return <BookLoader visible={creatingResume} />;
  }

  if (actionLoading) {
    return (
      <SnapResumeLoader
        messages={
          actionType === "export"
            ? ["Generating your PDF export...", "Adjusting layout and alignment...", "Optimizing for print quality...", "Finalizing your download..."]
            : ["Loading your resume preview...", "Rendering sections beautifully...", "Checking fonts and spacing...", "Preview is almost ready..."]
        }
      />
    );
  }

  // Setup Screen (Initial Title Assignment)
  if (!resumeId && !isDraftFlow) {
    return (
      <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
        {/* Top Header */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justify: "space-between",
            paddingHorizontal: 20,
            paddingTop: Math.max(insets.top + 12, 54),
            paddingBottom: 16,
            borderBottomWidth: 1,
            borderBottomColor: T.fieldBorder,
          }}
        >
          <TouchableOpacity activeOpacity={0.7} onPress={() => router.push("/Template")} style={{ padding: 4 }}>
            <MaterialIcons name="arrow-back" size={24} color={T.caps} />
          </TouchableOpacity>
          <Text style={{ fontSize: 20, fontWeight: "800", color: T.ink }}>Resume Setup</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 120 }}>
          {/* Mascot Banner Stage */}
          <View style={{ alignItems: "center", marginBottom: 28 }}>
            <View style={{ width: 90, height: 90, borderRadius: 24, backgroundColor: T.orangeBg, overflow: "hidden", marginBottom: 12 }}>
              <LottieView source={require("../../../assets/images/lionblink.json")} autoPlay loop style={{ width: "100%", height: "100%" }} />
            </View>
            <Text style={{ fontSize: 24, fontWeight: "800", color: T.ink, textAlign: "center" }}>Let's begin!</Text>
            <Text style={{ fontSize: 13, fontWeight: "600", color: T.caps, textAlign: "center", marginTop: 4, maxWidth: 280 }}>
              Start with a title, then build each section of your resume.
            </Text>
          </View>

          {/* Form Box */}
          <View
            style={{
              borderRadius: 24,
              borderWidth: 1,
              borderColor: T.fieldBorder,
              backgroundColor: "#FFFFFF",
              padding: 20,
              shadowColor: "#000000",
              shadowOpacity: 0.04,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 4 },
              elevation: 2,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 }}>
              <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: T.blueBg, alignItems: "center", justifyContent: "center" }}>
                <MaterialIcons name="description" size={24} color={T.blue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: "800", color: T.ink }}>{templateName || "Selected template"}</Text>
                <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 0.6, color: T.caps, textTransform: "uppercase" }}>Selected Template</Text>
              </View>
            </View>

            <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: T.caps, marginBottom: 8 }}>
              Resume Title
            </Text>

            <TextInput
              value={resumeTitle}
              onChangeText={setResumeTitle}
              placeholder="e.g. Product designer journey"
              placeholderTextColor={T.caps}
              style={{
                backgroundColor: T.fieldBg,
                borderWidth: 1,
                borderColor: T.fieldBorder,
                borderRadius: 16,
                paddingHorizontal: 16,
                paddingVertical: 14,
                fontSize: 15,
                fontWeight: "600",
                color: T.ink,
                marginBottom: 20,
              }}
              editable={!creatingResume}
            />

            {/* 3D Duolingo CTA */}
            <TouchableOpacity activeOpacity={0.92} onPress={handleCreateAndContinue} disabled={creatingResume}>
              <View style={{ borderRadius: 20, paddingBottom: 4, backgroundColor: T.greenPressed }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", borderRadius: 20, paddingVertical: 16, backgroundColor: T.green }}>
                  <MaterialIcons name="play-arrow" size={22} color="#FFFFFF" />
                  <Text style={{ marginLeft: 6, fontSize: 15, fontWeight: "900", letterSpacing: 0.8, color: "#FFFFFF" }}>CREATE RESUME</Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // Workspace View (Sections Builder)
  const completedCount = draft ? ["personal-information", "education", "experience", "skills", "projects"].filter((section) => isSectionComplete(section, draft)).length : 0;
  const progressPercent = Math.round((completedCount / 5) * 100);
  const isDraftReady = draft && isResumeDraftComplete(draft);
  const remainingCount = 5 - completedCount;

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      {/* Header Bar */}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justify: "space-between",
          paddingHorizontal: 20,
          paddingTop: Math.max(insets.top + 12, 54),
          paddingBottom: 16,
          borderBottomWidth: 1,
          borderBottomColor: T.fieldBorder,
        }}
      >
        <TouchableOpacity activeOpacity={0.7} onPress={() => router.push("/Template")} style={{ padding: 4 }}>
          <MaterialIcons name="arrow-back" size={24} color={T.caps} />
        </TouchableOpacity>
        <Text style={{ fontSize: 20, fontWeight: "800", color: T.ink }}>{templateName || "Resume"}</Text>
        <View style={{ borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: T.orangeBg }}>
          <Text style={{ fontSize: 11, fontWeight: "800", color: T.orange }}>DRAFT</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 120 }}>
        {/* Progress Tracker Card */}
        <View
          style={{
            borderRadius: 24,
            borderWidth: 1,
            borderColor: T.fieldBorder,
            backgroundColor: T.fieldBg,
            padding: 18,
            marginBottom: 20,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: T.orangeBg, alignItems: "center", justifyContent: "center" }}>
                <MaterialIcons name="alt-route" size={20} color={T.orange} />
              </View>
              <View>
                <Text style={{ fontSize: 10.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", color: T.caps }}>YOUR RESUME PATH</Text>
                <Text style={{ fontSize: 14, fontWeight: "800", color: T.ink, marginTop: 1 }}>{completedCount} of 5 sections saved</Text>
              </View>
            </View>
            <Text style={{ fontSize: 18, fontWeight: "900", color: T.blue }}>{progressPercent}%</Text>
          </View>

          <View style={{ height: 8, borderRadius: 4, backgroundColor: T.fieldBorder, overflow: "hidden" }}>
            <View style={{ height: "100%", width: `${progressPercent}%`, borderRadius: 4, backgroundColor: T.green }} />
          </View>
        </View>

        {/* Action Header Button Section */}
        <View style={{ marginBottom: 20 }}>
          {isDraftFlow ? (
            <View>
              {/* Helpful Nudge Indicator when disabled */}
              {!isDraftReady && (
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginBottom: 8 }}>
                  <MaterialIcons name="info-outline" size={15} color={T.orange} />
                  <Text style={{ fontSize: 12, fontWeight: "700", color: T.orange }}>
                    Complete {remainingCount} more section{remainingCount > 1 ? "s" : ""} to enable
                  </Text>
                </View>
              )}

              <TouchableOpacity
                activeOpacity={isDraftReady ? 0.92 : 1}
                onPress={handleCreateDraft}
                disabled={creatingResume || !isDraftReady}
                style={{ opacity: isDraftReady ? 1 : 0.7 }}
              >
                <View
                  style={{
                    borderRadius: 16,
                    paddingBottom: 4,
                    backgroundColor: isDraftReady ? T.greenPressed : T.disabledBorder,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "center",
                      borderRadius: 16,
                      paddingVertical: 14,
                      backgroundColor: isDraftReady ? T.green : T.disabledBg,
                    }}
                  >
                    <MaterialIcons
                      name={isDraftReady ? "check-circle" : "lock"}
                      size={18}
                      color={isDraftReady ? "#FFFFFF" : T.caps}
                    />
                    <Text
                      style={{
                        marginLeft: 6,
                        fontSize: 13.5,
                        fontWeight: "900",
                        letterSpacing: 0.6,
                        color: isDraftReady ? "#FFFFFF" : T.caps,
                      }}
                    >
                      CREATE RESUME
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handlePreview}
                style={{
                  flex: 1,
                  height: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: T.fieldBorder,
                  backgroundColor: T.fieldBg,
                }}
              >
                <MaterialIcons name="visibility" size={18} color={T.ink} />
                <Text style={{ marginLeft: 6, fontSize: 13.5, fontWeight: "700", color: T.ink }}>Preview</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleExportPdf}
                style={{
                  flex: 1,
                  height: 44,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 16,
                  backgroundColor: T.blue,
                }}
              >
                <MaterialIcons name="file-download" size={18} color="#FFFFFF" />
                <Text style={{ marginLeft: 6, fontSize: 13.5, fontWeight: "700", color: "#FFFFFF" }}>Export PDF</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Section Cards List */}
        <Text style={{ marginBottom: 14, fontSize: 11, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: T.caps }}>SECTIONS</Text>

        {templateDetailTabs.map((tab, index) => {
          const palette = tabPalette[index % tabPalette.length];
          const isComplete = isSectionComplete(tab.name, draft);

          return (
            <TouchableOpacity
              key={tab.name}
              activeOpacity={0.85}
              onPress={() => handleSectionPress(tab)}
              style={{
                marginBottom: 12,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: isComplete ? T.green : T.fieldBorder,
                backgroundColor: isComplete ? T.greenBg : "#FFFFFF",
                padding: 16,
                flexDirection: "row",
                alignItems: "center",
                shadowColor: "#000000",
                shadowOpacity: 0.04,
                shadowRadius: 6,
                shadowOffset: { width: 0, height: 2 },
                elevation: 1,
              }}
            >
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: palette.bg, alignItems: "center", justifyContent: "center", marginRight: 14 }}>
                <MaterialIcons name={tab.icon} size={22} color={palette.icon} />
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "800", color: T.ink }}>
                  {tab.label}
                </Text>
                <Text numberOfLines={1} style={{ marginTop: 2, fontSize: 12, fontWeight: "600", color: T.caps }}>
                  {tab.description}
                </Text>
              </View>

              <View style={{ marginLeft: 10, alignItems: "center", justifyContent: "center" }}>
                {isComplete ? (
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: T.green, alignItems: "center", justifyContent: "center" }}>
                    <MaterialIcons name="check" size={16} color="#FFFFFF" />
                  </View>
                ) : (
                  <MaterialIcons name="chevron-right" size={24} color={T.caps} />
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

export default TemplateDetail;