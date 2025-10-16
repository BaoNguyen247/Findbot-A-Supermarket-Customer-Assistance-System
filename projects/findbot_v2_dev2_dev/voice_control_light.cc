#include "os.h"
#include "sl_power_manager.h"
#include "sl_status.h"
#include "sl_led.h"
#include "sl_simple_led_instances.h"
#include "voice_control_light.h"
#include "recognize_commands.h"
#include "recognize_commands_config.h"
#include "sl_tflite_micro_model.h"
#include "sl_tflite_micro_init.h"
#include "sl_ml_audio_feature_generation.h"
#include "sl_sleeptimer.h"
#include "sl_uartdrv_instances.h"
#include "uartdrv.h"
#include "em_letimer.h"
#include "em_device.h"
#include "em_chip.h"
#include "em_cmu.h"
#include "em_emu.h"
#include <stdbool.h>
/*******************************************************************************
 *******************************   DEFINES   ***********************************
 ******************************************************************************/
#ifndef INFERENCE_INTERVAL_MS
#define INFERENCE_INTERVAL_MS 200
#endif
#ifndef TASK_STACK_SIZE
#define TASK_STACK_SIZE       512
#endif
#ifndef TASK_PRIORITY
#define TASK_PRIORITY         20
#endif 

#ifndef TASK_PRIORITY2
#define TASK_PRIORITY2        21
#endif

#define COUNTDOWN_HELLO   20
#define COUNTDOWN_TIM   60

#define LETIMER_CLOCK_FREQ  32768
#define RX_BUFFER_SIZE 1
static RecognizeCommands *command_recognizer = nullptr;
static OS_TCB tcb;
static OS_TCB tcb2;
static CPU_STK stack[TASK_STACK_SIZE];
static CPU_STK stack2[TASK_STACK_SIZE];
uint32_t timer_frequency = LETIMER_CLOCK_FREQ;
int dk = 1;                  //Điều khiển đèn báo hiệu của phiên
int interupt = 0;            //Báo hiệu có ngắt để chương trình nhảy vào xử lý công việc   0 = không, 1 = có
//int sw = 0;                  //Biến được sử dụng để lock và unlock trạng thái tìm,sử dụng khi khách hàng nói tìm nhưng không nói ten6 sản phẩm
static uint8_t rxBuffer[RX_BUFFER_SIZE];

bool activemode = false;    //Chuyển giữa lắng nghe duy nhất xin chào và lắng nghe nhiều từ
bool lock = false;         //Khóa tạm thời ngừng lắng nghe toàn bộ từ khóa (Điều khiển dựa vào USART từ Raspberry)
//bool tim_lock = false;     //Khóa của trạng thái tìm
bool reactivate = false;   //Khóa của kích hoạt lại phiên
bool remind = false;
bool remindtrigger = false;
bool hellosession = false;
bool ask = false;
uint8_t endsession  = 100;
uint8_t remindmessage = 101;
uint8_t reactivatemessage = 102;
uint8_t cache;
/*USER FUNCTION*/

void initLetimer(void)
{
  uint32_t target_top_value = LETIMER_CLOCK_FREQ * COUNTDOWN_HELLO; // 32768 * 15 = 491520
  LETIMER_Init_TypeDef letimerInit = LETIMER_INIT_DEFAULT;
  // Enable clock to the LE modules interface
  CMU_ClockEnable(cmuClock_LETIMER0, true);

  // Reload COMP0 on underflow, set output, and run in one-shot mode
  letimerInit.comp0Top  = true;
  letimerInit.ufoa0     = letimerUFOAToggle;
  letimerInit.repMode   = letimerRepeatOneshot;
  letimerInit.enable = false;
  letimerInit.topValue  = target_top_value;
  LETIMER_RepeatSet(LETIMER0, 0, 1);
  LETIMER_Init(LETIMER0, &letimerInit );
  LETIMER_IntEnable(LETIMER0, LETIMER_IF_UF); // Kích hoạt ngắt Underflow
  NVIC_EnableIRQ(LETIMER0_IRQn);              // Bật ngắt LETIMER0 trong NVIC
  LETIMER_Enable(LETIMER0,true);
}


void findbotUartcallback(struct UARTDRV_HandleData *handle,
                         Ecode_t transferStatus,
                         uint8_t *data,
                         UARTDRV_Count_t transferCount){
  if (transferStatus == ECODE_EMDRV_UARTDRV_OK)
  {
      uint8_t messagecode =  rxBuffer[0];
      printf("Gia tri nhan duoc la: %d", messagecode); //Gia tri nay duoc su dung de lock, unlock, mode1, mode2
      printf("\n"); // Xuong dong sau khi in xong tat ca cac byte
      switch (messagecode){
        case 1:
          lock = true;
          break;
        case 2:
          lock = false;
          break;
        case 3:
          activemode = true;
          break;
        case 4:
          activemode = false;
          break;
        case 5:
          reactivate = true;
          break;
        default:
          printf("Message code wrong !\n");
          break;
      }
  }
  UARTDRV_Receive(sl_uartdrv_eusart_ints_handle, rxBuffer, RX_BUFFER_SIZE, findbotUartcallback);
}

void activateLetimerOneShot(int seconds)
{
    uint32_t time = timer_frequency * seconds;
    sl_led_turn_on(&sl_led_led0);
    LETIMER_TopSet (LETIMER0, time);
    LETIMER_RepeatSet(LETIMER0, 0, 1);
    LETIMER_CounterSet(LETIMER0, LETIMER_CompareGet(LETIMER0, 0));
    LETIMER_Enable(LETIMER0, true);
    printf("LETIMER da duoc kich hoat va dang chay.\n");

}


static void voice_AI_task(void *arg);
static void voice_process_task(void *arg);

static sl_status_t run_inference()
{
  // Update model input tensor
  sl_status_t status = sl_ml_audio_feature_generation_fill_tensor(sl_tflite_micro_get_input_tensor());
  if (status != SL_STATUS_OK){
    return SL_STATUS_FAIL;
  }
  // Run the model on the spectrogram input and make sure it succeeds.
  TfLiteStatus invoke_status = sl_tflite_micro_get_interpreter()->Invoke();
  if (invoke_status != kTfLiteOk) {
    return SL_STATUS_FAIL;
  }

  return SL_STATUS_OK;
}


/***************************************************************************//**
 * Processes the output from a model inference
 ******************************************************************************/
static sl_status_t process_output(){
  uint8_t found_command_index = 0;
  uint8_t score = 0;
  bool is_new_command = false;
  uint32_t current_time_stamp;
  UARTDRV_Receive(sl_uartdrv_eusart_ints_handle, rxBuffer, RX_BUFFER_SIZE, findbotUartcallback);
  current_time_stamp = sl_sleeptimer_tick_to_ms(sl_sleeptimer_get_tick_count());
  TfLiteStatus process_status = command_recognizer->ProcessLatestResults(
      sl_tflite_micro_get_output_tensor(), current_time_stamp, &found_command_index, &score, &is_new_command);

  if (process_status != kTfLiteOk) {
    return SL_STATUS_FAIL;
  }

  if(interupt){
      if(dk){
          sl_led_turn_on(&sl_led_led0);    //Bật/tắt đèn dể báo hiệu phiên hoạt động/nghỉ
      }else{
          sl_led_turn_off(&sl_led_led0);
      }
      UARTDRV_TransmitB(sl_uartdrv_eusart_ints_handle, &endsession, 1);
      interupt = 0;
  }

  if(reactivate){
      activateLetimerOneShot(40); //Sau khi sai nhắc nhở khách hàng nói lại nên cần kích hoạt phiên để gia hạn thời gian và không cần phải nói lại từ "xin chào"
      reactivate = false;
  }
  if(remindtrigger){
      if(!remind){
          UARTDRV_TransmitB(sl_uartdrv_eusart_ints_handle, &remindmessage, 1);
          printf("Nhac nho\r\n");
          remind = true;
          remindtrigger = false;
          activemode = true;
          activateLetimerOneShot(30);
      }else{
          remind = false;
          remindtrigger = false;
      }
  }
  if(!lock){      //Tạm thời khóa khi đang phát audio
   if(is_new_command){
       if(found_command_index != 53){   //kiểm tra khác unknown
          if(activemode == false){      //Chế độ chỉ cho phép nghe 1 từ xin chào
              if(found_command_index == 51){    //Nếu là xin chào kích hoạt phiên
                  hellosession = true;
                  remind = false;
                  printf("Heard %s (%d) @%ldms\r\n", kCategoryLabels[found_command_index], score, current_time_stamp);
                  UARTDRV_TransmitB(sl_uartdrv_eusart_ints_handle, &found_command_index, 1);
                  activemode = true;
                  ask =false;
                  activateLetimerOneShot(30);  //duy trì phiên của hello 30s
              }
          }else{
                  if((found_command_index != 0) && (found_command_index != 20) && (found_command_index != 21) && (found_command_index != 22) && (found_command_index != 23) && (found_command_index != 51)){
                          //loại trừ "tim","dung","sai","chinh xac","khong","xinchao" => lắng nghe tên sản phẩm
                           printf("Heard %s (%d) @%ldms\r\n", kCategoryLabels[found_command_index], score, current_time_stamp);
                           UARTDRV_TransmitB(sl_uartdrv_eusart_ints_handle, &found_command_index, 1);
                           remind = true;
                           remindtrigger = false;
                           ask = true;

                      }
                  else{   //Lắng nghe các câu lệnh đúng/sai,...
                      if(ask){
                          if(((found_command_index == 20) || (found_command_index == 22))){   //Đúng, chính xác
                             UARTDRV_TransmitB(sl_uartdrv_eusart_ints_handle, &found_command_index, 1);
                             printf("heard Dung \r\n");
                             remind = true;
                             remindtrigger = false;
                             ask = false;
                          }
                          if(((found_command_index == 21) || (found_command_index == 23)) && (score >= 230)){   //Sai, không
                             UARTDRV_TransmitB(sl_uartdrv_eusart_ints_handle, &found_command_index, 1);
                             printf("heard Sai \r\n");
                             remind = true;
                             remindtrigger = false;
                             ask =false;
                          }
                      }else{
                          if(found_command_index == 51){   //Nghe được từ xin chào
                              hellosession = true;
                              remind = false;
                              if(hellosession){
                                  printf("hellosession_up = true\r\n");
                              }else{
                                  printf("hellosession_up = false\r\n");
                              }
                              printf("Heard %s (%d) @%ldms\r\n", kCategoryLabels[found_command_index], score, current_time_stamp);
                              UARTDRV_TransmitB(sl_uartdrv_eusart_ints_handle, &found_command_index, 1);
                              activemode = true;
                              activateLetimerOneShot(30);  //20s
                              ask =false;
                          }
                      }
                  }
              }
          }
       }
  }
  return SL_STATUS_OK;
}

void voice_AI_inference_init(void)
{

  RTOS_ERR err;

  // Create Application Task
  char task_name[] = "voice AI inference task";
  OSTaskCreate(&tcb,
               task_name,
               voice_AI_task,
               DEF_NULL,
               TASK_PRIORITY,
               &stack[0],
               (TASK_STACK_SIZE / 10u),
               TASK_STACK_SIZE,
               0u,
               0u,
               DEF_NULL,
               (OS_OPT_TASK_STK_CLR),
               &err);

  EFM_ASSERT((RTOS_ERR_CODE_GET(err) == RTOS_ERR_NONE));
}

void voice_process_init(void){
  RTOS_ERR err;
  char task_name[] = "void process task";
  OSTaskCreate(&tcb2,
               task_name,
               voice_process_task,
               DEF_NULL,
               TASK_PRIORITY2,
               &stack2[0],
               (TASK_STACK_SIZE / 10u),
               TASK_STACK_SIZE,
               0u,
               0u,
               DEF_NULL,
               (OS_OPT_TASK_STK_CLR),
               &err);

  EFM_ASSERT((RTOS_ERR_CODE_GET(err) == RTOS_ERR_NONE));

}

void voice_AI_task(void *arg)
{
  initLetimer();
  RTOS_ERR err;
  (void)&arg;

  printf("Findbot Project\r\n");
  printf("  threshold=%d\r\n", DETECTION_THRESHOLD);
  printf("  suppression time=%d ms\r\n", SUPPRESSION_TIME_MS);
  printf("Listening for keywords...\r\n");
  sl_ml_audio_feature_generation_init();
  
  // Instantiate CommandRecognizer  
  static RecognizeCommands static_recognizer(sl_tflite_micro_get_error_reporter(),
                                             DETECTION_THRESHOLD,
                                             SUPPRESSION_TIME_MS);
  command_recognizer = &static_recognizer;

  // Add EM1 requirement to allow microphone sampling 
  sl_power_manager_add_em_requirement(SL_POWER_MANAGER_EM1);

  while (1) {
    // Wait INFERENCE_INTERVAL_MS ms 
    OSTimeDlyHMSM(0, 0, 0, INFERENCE_INTERVAL_MS, OS_OPT_TIME_PERIODIC, &err);
    EFM_ASSERT((RTOS_ERR_CODE_GET(err) == RTOS_ERR_NONE));

    // Perform a word detection
    sl_ml_audio_feature_generation_update_features();
    run_inference();
  }
}


void voice_process_task(void *arg){

  RTOS_ERR err;
  (void)&arg;
  while(1){
     OSTimeDlyHMSM(0, 0, 0, 100, OS_OPT_TIME_PERIODIC, &err);
     EFM_ASSERT((RTOS_ERR_CODE_GET(err) == RTOS_ERR_NONE));
     process_output();
  }
}

// Trình xử lý ngắt LETIMER0
void LETIMER0_IRQHandler(void)
{
    uint32_t flags;

    // Luôn luôn xử lý ngắt trong atomic section để tránh race condition
    CORE_ATOMIC_SECTION(
        flags = LETIMER_IntGet(LETIMER0); // Lấy các cờ ngắt
        LETIMER_IntClear(LETIMER0, flags); // Xóa các cờ ngắt
    )


    if (flags & LETIMER_IF_UF) // Kiểm tra nếu ngắt do underflow
    {
        activemode = false;
        dk = 0;
        interupt = 1;
        if (hellosession) {
          remindtrigger = true;
          hellosession = false;
        }
        ask = false;
    }
}



