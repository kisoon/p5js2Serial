#ifndef P5_SERIAL2_DATA_H
#define P5_SERIAL2_DATA_H
#include <Arduino.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>

// Non-blocking line receiver. No heap allocation in the receive path.
class P5Serial2 {
 public:
  static const size_t MAX_FIELDS = 8;
  static const size_t MAX_PACKET = 160; // UTF-8 bytes, excluding newline
  explicit P5Serial2(Stream& stream) : io(stream) { reset(); }

  // Call repeatedly in loop(). Returns true only for a complete, valid packet.
  // Accessors remain valid until the next readDatas() or readData() call.
  bool readData(size_t expected = 1) {
    errorMessage = "";
    if (expected < 1 || expected > MAX_FIELDS) { errorMessage = "invalid count"; return false; }
    if (!readDatas()) return false;
    if (count == expected) return true;
    count = 0;
    errorMessage = "invalid packet or field count";
    return false;
  }

  bool readFields() { return readDatas(); } // Earlier method name

  size_t fieldCount() const { return count; }

  // Accept any field count up to MAX_FIELDS. Parsing is shared with readData().
  bool readDatas() {
    errorMessage = "";
    if (ready) { used = 0; ready = false; count = 0; }
    while (io.available() > 0) {
      int value = io.read();
      if (value < 0) break;
      char ch = (char)value;
      if (ch == '\n') {
        if (overflow) { reset(); errorMessage = "packet too long"; return false; }
        if (used && buffer[used - 1] == '\r') used--;
        buffer[used] = 0;
        ready = true;
        if (!parse()) {
          count = 0; errorMessage = "invalid packet or field count"; return false;
        }
        return true;
      }
      if (ch == 0) overflow = true; // embedded NUL is not a supported text field
      if (!overflow) {
        if (used < MAX_PACKET) buffer[used++] = ch;
        else overflow = true; // discard whole oversized packet, never use truncated data
      }
    }
    return false;
  }
  const char* text(size_t index = 0) const { return index < count ? fields[index] : ""; }
  // Use isNumber()/isBoolean() to validate before applying commands.
  bool isNumber(size_t index = 0) const {
    if (index >= count) return false;
    const char* p = fields[index];
    while (*p == ' ' || *p == '\t') ++p;
    if (*p == '+' || *p == '-') ++p;
    bool digits = false;
    while (*p >= '0' && *p <= '9') { digits = true; ++p; }
    if (*p == '.') { ++p; while (*p >= '0' && *p <= '9') { digits = true; ++p; } }
    if (!digits) return false;
    if (*p == 'e' || *p == 'E') {
      ++p; if (*p == '+' || *p == '-') ++p;
      bool exponent = false;
      while (*p >= '0' && *p <= '9') { exponent = true; ++p; }
      if (!exponent) return false;
    }
    while (*p == ' ' || *p == '\t') ++p;
    return !*p && isfinite(strtod(fields[index], 0));
  }
  double number(size_t index = 0) const { return isNumber(index) ? strtod(fields[index], 0) : NAN; }
  bool isBoolean(size_t index = 0) const {
    return index < count && (!strcmp(text(index), "true") || !strcmp(text(index), "false") ||
      !strcmp(text(index), "1") || !strcmp(text(index), "0"));
  }
  bool boolean(size_t index = 0) const { return !strcmp(text(index), "true") || !strcmp(text(index), "1"); }
  const char* error() const { return errorMessage; }

  // Numbers/strings/chars/bools supported. This writes synchronously via Stream.
  template<typename First, typename... Rest>
  void sendData(const First& first, const Rest&... rest) {
    writeField(first); writeRest(rest...); io.print('\n');
  }
 private:
  Stream& io;
  char buffer[MAX_PACKET + 1];
  char* fields[MAX_FIELDS];
  size_t used, count;
  bool overflow, ready;
  const char* errorMessage;
  void reset() { used = count = 0; overflow = ready = false; errorMessage = ""; }
  bool parse() {
    char* src = buffer;
    char* dst = buffer;
    count = 1; fields[0] = dst;
    while (*src) {
      char ch = *src++;
      if (ch == '\\') {
        ch = *src++;
        if (ch == 'n') ch = '\n';
        else if (ch == 'r') ch = '\r';
        else if (ch != '\\' && ch != ',') return false;
        *dst++ = ch;
      } else if (ch == ',') {
        *dst++ = 0;
        if (count == MAX_FIELDS) return false;
        fields[count++] = dst;
      } else *dst++ = ch;
    }
    *dst = 0; return true;
  }
  void writeText(const char* value) {
    if (!value) return;
    while (*value) {
      char ch = *value++;
      if (ch == '\n') io.print("\\n");
      else if (ch == '\r') io.print("\\r");
      else { if (ch == ',' || ch == '\\') io.print('\\'); io.print(ch); }
    }
  }
  void writeField(const char* value) { writeText(value); }
  void writeField(char value) { char text[2] = {value, 0}; writeText(text); }
  void writeField(bool value) { io.print(value ? "true" : "false"); }
  void writeField(const String& value) { writeText(value.c_str()); }
  template<typename T> void writeField(const T& value) { io.print(value); }
  void writeRest() {}
  template<typename First, typename... Rest>
  void writeRest(const First& first, const Rest&... rest) { io.print(','); writeField(first); writeRest(rest...); }
};
#endif
