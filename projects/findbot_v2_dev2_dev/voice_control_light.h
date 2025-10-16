/***************************************************************************//**
 * @file
 * @brief Top level application functions
 *******************************************************************************
 * # License
 * <b>Copyright 2021 Silicon Laboratories Inc. www.silabs.com</b>
 *******************************************************************************
 *
 * The licensor of this software is Silicon Laboratories Inc. Your use of this
 * software is governed by the terms of Silicon Labs Master Software License
 * Agreement (MSLA) available at
 * www.silabs.com/about-us/legal/master-software-license-agreement. This
 * software is distributed to you in Source Code format and is governed by the
 * sections of the MSLA applicable to Source Code.
 *
 ******************************************************************************/
#ifndef VOICE_CONTROL_LIGHT_H
#define VOICE_CONTROL_LIGHT_H

#ifdef __cplusplus
extern "C" {
#endif

/***************************************************************************//**
 * Initialize application.
 ******************************************************************************/
//RTOS 2 task chạy song song 1 cho chạy inference AI, 1 cho chạy xử lý logic chương trình chính
void voice_AI_inference_init(void);
void voice_process_init(void);
#ifdef __cplusplus
}
#endif

#endif // VOICE_CONTROL_LIGHT_H
