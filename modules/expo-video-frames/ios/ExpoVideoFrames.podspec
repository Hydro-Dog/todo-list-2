Pod::Spec.new do |s|
  s.name           = 'ExpoVideoFrames'
  s.version        = '0.1.0'
  s.summary        = 'Извлечение реальных кадров видео (не keyframe)'
  s.description    = 'Декодирует точный кадр видео по времени для подготовки анимаций'
  s.author         = ''
  s.homepage       = 'https://localhost'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
