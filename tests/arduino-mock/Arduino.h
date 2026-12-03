#pragma once
#include <cstdlib>
#include <string>
#include <sstream>
#include <stddef.h>
class String {
 std::string value;
 public: String(const char* text):value(text){} const char* c_str() const { return value.c_str(); }
 long toInt() const { return std::atol(value.c_str()); }
 float toFloat() const { return std::strtof(value.c_str(), nullptr); }
 bool operator==(const char* text) const { return value == text; }
};
class Stream {
 public:
 std::string input, output;
 virtual ~Stream() {}
 int available() { return input.size(); }
 int read() { if(input.empty()) return -1; unsigned char ch=input[0]; input.erase(0,1); return ch; }
 void print(const char* text) { output += text; }
 void print(char ch) { output += ch; }
 template<typename T> void print(T value) { std::ostringstream out; out << value; output += out.str(); }
};
