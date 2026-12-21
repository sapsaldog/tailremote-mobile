#pragma once
#include <windows.h>
#include <cstdint>
#include <mutex>
#include <condition_variable>
#include <thread>
#include <string_view>

namespace tv {
class Input {
public:
    using InputSink = void (*)(void* ctx, UINT count, const INPUT* events);

    explicit Input(RECT bounds, InputSink sink = nullptr, void* sinkCtx = nullptr)
        : bounds_(bounds), sink_(sink), sinkCtx_(sinkCtx) {
        // Плавность обзора: относительные движения (тег 0x07) копятся в буфер и
        // равномерно drain-ятся рабочим потоком, чтобы джиттер сети не давал рывки камеры.
        relThread_ = std::thread([this] { relWorker(); });
    }
    ~Input();
    void setBounds(RECT bounds) { std::lock_guard lock(mutex_); bounds_ = bounds; }
    void receive(std::string_view message);
    void receiveBinary(const uint8_t* data, size_t len);
    void release();
    void close();
private:
    void sendInputs(UINT count, INPUT* events);
    void mouse(DWORD flags, LONG x = 0, LONG y = 0, DWORD data = 0);
    void mouseButton(uint8_t button, bool down);
    void sendKey(uint8_t encoded, bool up);
    bool isKeyHeld(uint8_t encoded) const;
    void releaseMagnifyCtrl();
    void handleKey(std::string_view code, bool down);
    void handleWheel(double dxRaw, double dyRaw);
    void handleMagnify(std::string_view phase, bool hasPos, double x, double y, double amount);
    void handleTouch(uint8_t action, uint16_t xRaw, uint16_t yRaw, uint8_t id);
    void releaseLocked();
    void relWorker();

    RECT bounds_;
    InputSink sink_ = nullptr;
    void* sinkCtx_ = nullptr;
    std::mutex mutex_;
    // сериализация фактического SendInput (см. sendInputs); захват после mutex_
    std::mutex sendMutex_;
    uint64_t keys_[4]{};
    uint8_t buttons_ = 0;
    uint32_t lastPointerSeq_ = 0;
    bool hasPointerSeq_ = false;
    bool closed_ = false;
    double wheelX_ = 0.0;
    double wheelY_ = 0.0;
    bool magnifyActive_ = false;
    bool magnifySynthCtrl_ = false;
    double magnifyAccum_ = 0.0;
    uint32_t touchFrameId_ = 1;
    bool touchActive_[10]{};
    bool touchInjected_ = false;
    // Сглаживание относительных движений (обзор камеры): отдельный мьютекс,
    // накопитель дельт и рабочий поток (не зависит от mutex_, чтобы не блокировать ввод).
    std::mutex relMutex_;
    std::condition_variable relCv_;
    double relPendX_ = 0.0;
    double relPendY_ = 0.0;
    bool relStop_ = false;
    std::thread relThread_;
};
}
