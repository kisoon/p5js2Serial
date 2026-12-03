#include <P5Serial2.h>
#include <cassert>
#include <iostream>
int main() {
 Stream stream; P5Serial2 data(stream);
 stream.input="128,a\n";
 assert(data.readData(2)); assert(data.number()==128); assert(!strcmp(data.text(1),"a"));
 stream.input="0,한글\\,문자\\\\끝\\n다음,true,\r\n";
 assert(data.readData(4)); assert(data.number()==0); assert(data.boolean(2));
 assert(!strcmp(data.text(1),"한글,문자\\끝\n다음")); assert(!strcmp(data.text(3),""));
 data.sendData(128, "한글,문자\\끝\n다음", true, "");
 assert(stream.output=="128,한글\\,문자\\\\끝\\n다음,true,\n");
 stream.input="12"; assert(!data.readData()); stream.input=".5\n"; assert(data.readData()); assert(data.number()==12.5);
 stream.input="bad\n"; assert(data.readData()); assert(!data.isNumber()); assert(isnan(data.number()));
 stream.input="1,2,3\n5\n"; assert(!data.readData(2)); assert(data.readData()); assert(data.number()==5);
 stream.input=std::string(161,'a')+"\n6\n"; assert(!data.readData()); assert(!strcmp(data.error(),"packet too long"));
 assert(data.readData()); assert(data.number()==6);
 stream.input="bad\\q\n7\n"; assert(!data.readData()); assert(data.readData()); assert(data.number()==7);
 stream.input="trailing\\\n"; assert(!data.readData());
 stream.input="0x12\n"; assert(data.readData()); assert(!data.isNumber());
 stream.input="399,0\n1\n\n0,A,센서\\, A0\n";
 assert(data.readFields() && data.fieldCount()==2 && data.number()==399 && data.number(1)==0);
 assert(data.readFields() && data.fieldCount()==1 && !strcmp(data.text(),"1"));
 assert(data.readFields() && data.fieldCount()==1 && !strcmp(data.text(),""));
 assert(data.readFields() && data.fieldCount()==3 && !strcmp(data.text(2),"센서, A0"));
 stream.input="1,2,3,4,5,6,7,8,9\n7";
 assert(!data.readFields() && data.fieldCount()==0);
 assert(!data.readFields());
 stream.input=",8\r\n"; assert(data.readFields() && data.fieldCount()==2 && data.number(1)==8);
 std::cout << "Arduino helper host tests PASS\n";
}
