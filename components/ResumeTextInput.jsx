import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { getResumeFieldStyle } from "../utils/resumeFormatting";

const FONT_SIZES = [8, 9, 10, 11, 12, 14, 15, 16, 18, 20, 24, 28, 32, 36, 40, 48];

const hexToHsv = (hex) => {
  const value = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "141821";
  const [red, green, blue] = [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16) / 255);
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const delta = max - min;
  let hue = 0;

  if (delta) {
    if (max === red) hue = 60 * (((green - blue) / delta) % 6);
    else if (max === green) hue = 60 * ((blue - red) / delta + 2);
    else hue = 60 * ((red - green) / delta + 4);
  }

  return {
    hue: (hue + 360) % 360,
    saturation: max === 0 ? 0 : delta / max,
    value: max,
  };
};

const hsvToHex = (hue, saturation, value) => {
  const chroma = value * saturation;
  const hueSegment = (hue / 60) % 6;
  const secondary = chroma * (1 - Math.abs((hueSegment % 2) - 1));
  const [red, green, blue] = hueSegment < 1
    ? [chroma, secondary, 0]
    : hueSegment < 2
      ? [secondary, chroma, 0]
      : hueSegment < 3
        ? [0, chroma, secondary]
        : hueSegment < 4
          ? [0, secondary, chroma]
          : hueSegment < 5
            ? [secondary, 0, chroma]
            : [chroma, 0, secondary];
  const offset = value - chroma;
  return `#${[red, green, blue]
    .map((channel) => Math.round((channel + offset) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
};

export default function ResumeTextInput({
  formattingKey,
  formatting = {},
  onFormattingChange,
  onClose,
  controlsOnly = false,
  style,
  ...inputProps
}) {
  const [menu, setMenu] = useState(null);
  const [customColor, setCustomColor] = useState("");
  const [colorError, setColorError] = useState("");
  const [pickerColor, setPickerColor] = useState(() => hexToHsv("#141821"));
  const [planeSize, setPlaneSize] = useState({ width: 0, height: 0 });
  const [hueWidth, setHueWidth] = useState(0);
  const [anchor, setAnchor] = useState(null);
  const inputRef = useRef(null);
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const fieldStyle = getResumeFieldStyle(
    { formatting: { fields: formatting } },
    formattingKey,
    { fontSize: style?.fontSize || 15, color: style?.color || "#141821" }
  );
  const fontSize = fieldStyle.fontSize || 15;
  const color = fieldStyle.color || "#141821";
  const selectedColor = hsvToHex(pickerColor.hue, pickerColor.saturation, pickerColor.value);

  useEffect(() => {
    if (menu === "color") {
      setPickerColor(hexToHsv(color));
      setCustomColor(color);
      setColorError("");
    }
  }, [menu, color]);

  const applyColor = (value) => {
    const normalizedColor = value.startsWith("#") ? value : `#${value}`;
    if (!/^#[0-9a-f]{6}$/i.test(normalizedColor)) {
      setColorError("Use a 6-digit hex color.");
      return;
    }
    const formattedColor = normalizedColor.toUpperCase();
    setPickerColor(hexToHsv(formattedColor));
    setCustomColor(formattedColor);
    setColorError("");
    onFormattingChange?.(formattingKey, { ...fieldStyle, color: formattedColor });
    setMenu(null);
  };

  const updatePickerColor = (nextColor) => {
    setPickerColor(nextColor);
    const formattedColor = hsvToHex(nextColor.hue, nextColor.saturation, nextColor.value).toUpperCase();
    setCustomColor(formattedColor);
    setColorError("");
    onFormattingChange?.(formattingKey, { ...fieldStyle, color: formattedColor });
  };

  const updatePlaneColor = (event) => {
    if (!planeSize.width || !planeSize.height) return;
    const { locationX, locationY } = event.nativeEvent;
    const saturation = Math.max(0, Math.min(1, locationX / planeSize.width));
    const value = 1 - Math.max(0, Math.min(1, locationY / planeSize.height));
    updatePickerColor({ ...pickerColor, saturation, value });
  };

  const updateHue = (event) => {
    if (!hueWidth) return;
    const locationX = Math.max(0, Math.min(hueWidth, event.nativeEvent.locationX));
    updatePickerColor({ ...pickerColor, hue: (locationX / hueWidth) * 360 });
  };

  const toggleMenu = (nextMenu) => {
    if (menu === nextMenu) {
      setMenu(null);
      return;
    }

    inputRef.current?.measureInWindow((x, y, width, height) => {
      setAnchor({ x, y, width, height });
      setMenu(nextMenu);
    });
  };

  const containerStyle = controlsOnly
    ? { width: style?.width || 136, height: style?.height || 40 }
    : style?.flex
      ? { flex: style.flex, minWidth: 0 }
      : { width: "100%" };
  const panelWidth = Math.max(0, Math.min(300, windowWidth - 24));
  const preferredPanelHeight = menu === "color" ? 360 : 320;
  const spaceBelow = anchor ? windowHeight - anchor.y - anchor.height - 12 : windowHeight - 24;
  const spaceAbove = anchor ? anchor.y - 12 : windowHeight - 24;
  const showPanelBelow = spaceBelow >= preferredPanelHeight || spaceBelow >= spaceAbove;
  const panelMaxHeight = Math.max(120, Math.min(
    windowHeight - 24,
    anchor ? (showPanelBelow ? spaceBelow : spaceAbove) : windowHeight - 24
  ));
  const panelLeft = anchor
    ? Math.max(12, Math.min(anchor.x + anchor.width - panelWidth, windowWidth - panelWidth - 12))
    : 12;
  const panelTop = anchor
    ? showPanelBelow
      ? anchor.y + anchor.height + 4
      : Math.max(12, anchor.y - panelMaxHeight - 4)
    : 12;
  const colorPlaneHeight = Math.max(80, Math.min(176, panelMaxHeight - 180));
  const sizeListHeight = Math.max(90, Math.min(240, panelMaxHeight - 80));
  const formattingActions = (
    <View style={controlsOnly
      ? { height: 40, flexDirection: "row", alignItems: "center", justifyContent: "space-evenly" }
      : {
        position: "absolute",
        top: 0,
        right: 7,
        bottom: 0,
        flexDirection: "row",
        alignItems: inputProps.multiline ? "flex-start" : "center",
        paddingTop: inputProps.multiline ? 7 : 0,
        gap: 2,
      }}>
      <TouchableOpacity
        accessibilityLabel="Choose text color"
        onPress={() => toggleMenu("color")}
        style={{ width: 34, height: 36, alignItems: "center", justifyContent: "center" }}
      >
        <MaterialIcons name="palette" size={19} color={color} />
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityLabel="Choose font size"
        onPress={() => toggleMenu("size")}
        style={{ height: 36, flexDirection: "row", alignItems: "center", paddingHorizontal: 2 }}
      >
        <Text style={{ fontSize: 11, fontWeight: "800", color }}>{fontSize}</Text>
        <MaterialIcons name="arrow-drop-down" size={17} color={color} />
      </TouchableOpacity>
      {controlsOnly && onClose ? (
        <TouchableOpacity
          accessibilityLabel="Close formatting controls"
          onPress={onClose}
          style={{ width: 26, height: 36, alignItems: "center", justifyContent: "center" }}
        >
          <MaterialIcons name="close" size={18} color={color} />
        </TouchableOpacity>
      ) : null}
    </View>
  );

  return (
    <View ref={inputRef} collapsable={false} style={containerStyle}>
      {controlsOnly ? formattingActions : (
        <View style={style?.flex ? { flex: 1, minWidth: 0, position: "relative" } : { position: "relative" }}>
          <TextInput
            {...inputProps}
            style={[
              style,
              {
                paddingRight: 92,
                color,
              },
            ]}
          />
          {formattingActions}
        </View>
      )}

      <Modal visible={Boolean(menu)} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <View style={{ flex: 1 }}>
          <Pressable
            onPress={() => setMenu(null)}
            style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
          />
          <View
            style={{
              position: "absolute",
              left: panelLeft,
              top: panelTop,
              width: panelWidth,
              maxHeight: panelMaxHeight,
              borderWidth: 1,
              borderColor: "#D9DDE3",
              borderRadius: 12,
              backgroundColor: "#FFFFFF",
              padding: 12,
              elevation: 20,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <Text style={{ fontSize: 14, fontWeight: "800", color: "#141821" }}>
                {menu === "color" ? "Choose text color" : "Choose font size"}
              </Text>
              <TouchableOpacity
                accessibilityLabel="Close formatting options"
                onPress={() => setMenu(null)}
                style={{ width: 30, height: 30, alignItems: "center", justifyContent: "center" }}
              >
                <MaterialIcons name="close" size={20} color="#475569" />
              </TouchableOpacity>
            </View>

            {menu === "size" ? (
              <ScrollView style={{ maxHeight: sizeListHeight }} showsVerticalScrollIndicator>
                {FONT_SIZES.map((size) => (
                  <TouchableOpacity
                    key={size}
                    onPress={() => {
                      onFormattingChange?.(formattingKey, { ...fieldStyle, fontSize: size });
                      setMenu(null);
                    }}
                    style={{
                      minHeight: 42,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderBottomWidth: 1,
                      borderBottomColor: "#EAEBED",
                      paddingHorizontal: 8,
                    }}
                  >
                    <Text style={{ fontSize: 14, fontWeight: fontSize === size ? "800" : "600", color: "#141821" }}>{size} pt</Text>
                    <Text style={{ fontSize: Math.min(size, 24), color: "#475569" }}>Aa</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : (
              <>
                <View
                  accessibilityLabel="Color shade and brightness palette"
                  onLayout={({ nativeEvent }) => setPlaneSize(nativeEvent.layout)}
                  onStartShouldSetResponder={() => true}
                  onMoveShouldSetResponder={() => true}
                  onResponderGrant={updatePlaneColor}
                  onResponderMove={updatePlaneColor}
                  style={{
                    height: colorPlaneHeight,
                    overflow: "hidden",
                    borderRadius: 8,
                    backgroundColor: hsvToHex(pickerColor.hue, 1, 1),
                  }}
                >
                  <LinearGradient
                    pointerEvents="none"
                    colors={["#FFFFFF", "rgba(255,255,255,0)"]}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
                  />
                  <LinearGradient
                    pointerEvents="none"
                    colors={["rgba(0,0,0,0)", "#000000"]}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                    style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
                  />
                  <View
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      left: `${pickerColor.saturation * 100}%`,
                      top: `${(1 - pickerColor.value) * 100}%`,
                      width: 18,
                      height: 18,
                      marginLeft: -9,
                      marginTop: -9,
                      borderWidth: 2,
                      borderColor: "#FFFFFF",
                      borderRadius: 9,
                      backgroundColor: "transparent",
                    }}
                  />
                </View>

                <View
                  accessibilityLabel="Color hue slider"
                  onLayout={({ nativeEvent }) => setHueWidth(nativeEvent.layout.width)}
                  onStartShouldSetResponder={() => true}
                  onMoveShouldSetResponder={() => true}
                  onResponderGrant={updateHue}
                  onResponderMove={updateHue}
                  style={{ height: 20, marginTop: 12, justifyContent: "center" }}
                >
                  <LinearGradient
                    pointerEvents="none"
                    colors={["#FF0000", "#FFFF00", "#00FF00", "#00FFFF", "#0000FF", "#FF00FF", "#FF0000"]}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={{ height: 14, borderRadius: 7 }}
                  />
                  <View
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      left: `${(pickerColor.hue / 360) * 100}%`,
                      width: 20,
                      height: 20,
                      marginLeft: -10,
                      borderWidth: 2,
                      borderColor: "#FFFFFF",
                      borderRadius: 10,
                      backgroundColor: hsvToHex(pickerColor.hue, 1, 1),
                    }}
                  />
                </View>

                <View style={{ width: "100%", minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
                  <View style={{ width: 24, height: 24, flexShrink: 0, borderRadius: 6, backgroundColor: selectedColor }} />
                  <TextInput
                    accessibilityLabel="Custom text color in hex"
                    value={customColor}
                    onChangeText={(value) => {
                      setCustomColor(value);
                      setColorError("");
                    }}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={7}
                    placeholder="#2563EB"
                    style={{
                      flex: 1,
                      width: 0,
                      minWidth: 0,
                      borderWidth: 1,
                      borderColor: "#EAEBED",
                      borderRadius: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      color: "#141821",
                    }}
                  />
                  <TouchableOpacity onPress={() => applyColor(customColor)} style={{ minWidth: 68, flexShrink: 0, alignItems: "center", borderRadius: 10, backgroundColor: "#3B82F6", paddingHorizontal: 10, paddingVertical: 10 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>Apply</Text>
                  </TouchableOpacity>
                </View>
                {colorError ? <Text style={{ marginTop: 8, fontSize: 12, color: "#E5484D" }}>{colorError}</Text> : null}
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}
